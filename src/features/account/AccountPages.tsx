import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bell, Camera, CheckCircle2, CircleAlert, CreditCard, Eye, EyeOff, LockKeyhole, LogIn, LogOut, Pencil, RotateCw, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { ApiError, api, jsonBody, type PlatformUser } from "../../api/client";
import { postAuthDestination } from "./authNavigation";
import { useAuth } from "./useAuth";
import { getPasswordStrength } from "./passwordStrength";
import { UserAvatar } from "./avatars";
import { compressAvatarFile, PRESET_AVATARS } from "./avatarUtils";
import { OnboardingModal } from "./OnboardingModal";
import {
  getLocalReminderSettings,
  getNotificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  saveLocalReminderSettings,
  showAppNotification,
} from "../../app/notifications";
import "./account.css";

type AuthView = "login" | "register" | "forgot" | "admin-2fa";
type RegisterStep = "details" | "verify" | "password";
type ForgotStep = "request" | "reset";

interface ResendCodeRowProps {
  busy: boolean;
  waitSeconds: number;
  onResend: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
}

function ResendCodeRow({ busy, waitSeconds, onResend, secondaryLabel, onSecondary }: ResendCodeRowProps) {
  return (
    <div className="auth-resend-bar">
      <div className="auth-resend-copy">
        <span>Didn&apos;t receive the code?</span>
        <button
          type="button"
          className="auth-resend-btn"
          disabled={busy || waitSeconds > 0}
          onClick={onResend}
        >
          <RotateCw size={13} className={busy ? "auth-spin" : undefined} />
          {waitSeconds > 0 ? `Send again in ${waitSeconds}s` : "Send code again"}
        </button>
      </div>
      <button type="button" className="auth-inline-link" disabled={busy} onClick={onSecondary}>
        {secondaryLabel}
      </button>
    </div>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  minLength?: number;
  maxLength?: number;
  strength?: boolean;
}

function PasswordField({ label, value, onChange, autoComplete, minLength, maxLength = 128, strength = false }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const feedback = strength ? getPasswordStrength(value) : null;
  return (
    <label>
      {label}
      <span className="auth-password-field">
        <input
          autoComplete={autoComplete}
          type={visible ? "text" : "password"}
          minLength={minLength}
          maxLength={maxLength}
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
          required
        />
        <button
          type="button"
          className="auth-password-toggle"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </span>
      {feedback && (
        <span className={`password-strength strength-${feedback.label.toLowerCase()}`}>
          <span className="password-strength-track" role="progressbar" aria-label={`${label} strength`} aria-valuemin={0} aria-valuemax={4} aria-valuenow={feedback.score}>
            <span style={{ width: `${(feedback.score / 4) * 100}%` }} />
          </span>
          <small><strong>{feedback.label}.</strong> {feedback.hint}</small>
        </span>
      )}
    </label>
  );
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function ensureGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google) { resolve(); return; }
    const existing = document.querySelector<HTMLScriptElement>('script[data-typeforge-google="true"]');
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Google sign-in could not be loaded.")), { once: true });
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.typeforgeGoogle = "true";
      document.head.appendChild(script);
    }
  });
}

export function AuthPage() {
  const { user, loading, unavailable, setUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [view, setView] = useState<AuthView>(() => (searchParams.get("mode") === "register" ? "register" : "login"));
  const [registerStep, setRegisterStep] = useState<RegisterStep>("details");
  const [forgotStep, setForgotStep] = useState<ForgotStep>("request");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [problemCode, setProblemCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [emailVerificationEnabled, setEmailVerificationEnabled] = useState<boolean | null>(null);
  const [resendWait, setResendWait] = useState(0);
  const [adminChallengeToken, setAdminChallengeToken] = useState("");
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleLoginRef = useRef<(idToken: string) => void>(() => {});

  function clearNotices() { setProblem(""); setProblemCode(null); setMessage(""); }

  function acceptUser(nextUser: PlatformUser, successMessage: string) {
    setUser(nextUser);
    setProblem("");
    setMessage(successMessage);
    setPassword("");
    setConfirmPassword("");
    const destination = postAuthDestination(nextUser.role, searchParams.get("returnTo"), window.location.origin);
    if (destination) navigate(destination, { replace: true });
  }

  async function signInWithGoogle(idToken: string) {
    if (!idToken) { setProblem("Google did not return a sign-in token."); return; }
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{
        user?: PlatformUser;
        requiresTwoFactor?: boolean;
        email?: string;
        challengeToken?: string;
        resendAfterSeconds?: number;
        message?: string;
      }>(
        "/api/auth/google-sync",
        { method: "POST", body: jsonBody({ idToken }) }
      );
      if (result.requiresTwoFactor) {
        setEmail(result.email || "");
        setAdminChallengeToken(result.challengeToken || "");
        setPassword("");
        setView("admin-2fa");
        setOtp("");
        setResendWait(result.resendAfterSeconds ?? 60);
        setMessage(result.message || "Enter the administrator security code sent to your email.");
      } else if (result.user) {
        acceptUser(result.user, "Signed in with Google.");
      } else {
        setProblem("The account service did not finish signing in.");
      }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    googleLoginRef.current = (idToken) => { void signInWithGoogle(idToken); };
  });

  useEffect(() => {
    let active = true;
    void api<{ googleClientId: string | null; emailVerificationEnabled: boolean }>("/api/auth/config").then(async (config) => {
      if (!active) return;
      setEmailVerificationEnabled(config.emailVerificationEnabled);
      if (!config.googleClientId) return;
      try {
        await ensureGoogleIdentityScript();
        if (active) setGoogleClientId(config.googleClientId);
      } catch (cause) {
        if (active) setProblem(cause instanceof Error ? cause.message : "Google sign-in is unavailable.");
      }
    }).catch(() => {
      if (active) setEmailVerificationEnabled(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (resendWait <= 0) return;
    const timer = window.setTimeout(() => setResendWait((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendWait]);

  useEffect(() => {
    if (!googleClientId || user || !googleButtonRef.current || !window.google) return;
    googleButtonRef.current.replaceChildren();
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response) => { googleLoginRef.current(response.credential || ""); },
    });
    window.google.accounts.id.renderButton(googleButtonRef.current, {
      theme: "outline", size: "large", shape: "rectangular", text: "continue_with", width: 360,
    });
  }, [googleClientId, user]);

  async function submitLogin(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{
        user?: PlatformUser;
        requiresTwoFactor?: boolean;
        email?: string;
        challengeToken?: string;
        resendAfterSeconds?: number;
        message?: string;
      }>(
        "/api/auth/login",
        { method: "POST", body: jsonBody({ email, password }) }
      );
      if (result.requiresTwoFactor) {
        setEmail(result.email || email);
        setAdminChallengeToken(result.challengeToken || "");
        setPassword("");
        setView("admin-2fa");
        setOtp("");
        setResendWait(result.resendAfterSeconds ?? 60);
        setMessage(result.message || "Enter the administrator security code sent to your email.");
      } else if (result.user) {
        acceptUser(result.user, "You are signed in.");
      } else {
        setProblem("The account service did not finish signing in.");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.retryAfterSeconds) setResendWait(cause.retryAfterSeconds);
      if (cause instanceof ApiError && cause.code) setProblemCode(cause.code);
      setProblem(cause instanceof Error ? cause.message : "Could not complete sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function resendAdminCode() {
    if (resendWait > 0) return;
    if (!adminChallengeToken) {
      setProblem("Your verification session expired. Please sign in again to get a new code.");
      return;
    }
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ ok: boolean; resendAfterSeconds?: number; message?: string }>(
        "/api/auth/admin/resend-2fa",
        { method: "POST", body: jsonBody({ email, challengeToken: adminChallengeToken }) }
      );
      setResendWait(result.resendAfterSeconds ?? 60);
      setMessage(`${result.message || "A new administrator security code was sent."} Check your spam folder if it is missing.`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.retryAfterSeconds) setResendWait(cause.retryAfterSeconds);
      setProblem(cause instanceof Error ? cause.message : "Could not resend the administrator code.");
    } finally {
      setBusy(false);
    }
  }

  async function registerDirectly(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    if (displayName.trim().length < 2) { setProblem("Name must contain at least 2 characters."); return; }
    if (password.length < 8) { setProblem("Password must be at least 8 characters."); return; }
    if (password !== confirmPassword) { setProblem("Passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await api<{ user: PlatformUser }>(
        "/api/auth/register",
        { method: "POST", body: jsonBody({ displayName: displayName.trim(), email: email.trim(), password }) }
      );
      acceptUser(result.user, "Your account is ready.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.code) setProblemCode(cause.code);
      setProblem(cause instanceof Error ? cause.message : "Account creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function requestRegistrationCode(event?: FormEvent, stayOnVerify = false) {
    event?.preventDefault();
    if (stayOnVerify && resendWait > 0) return;
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ message: string; resendAfterSeconds?: number }>(
        "/api/auth/register/request-otp",
        { method: "POST", body: jsonBody({ displayName, email }) }
      );
      setMessage(stayOnVerify ? `${result.message} Check your spam folder if it is missing.` : result.message);
      setOtp("");
      setResendWait(result.resendAfterSeconds ?? 60);
      if (!stayOnVerify) setRegisterStep("verify");
    } catch (cause) {
      if (cause instanceof ApiError && cause.retryAfterSeconds) setResendWait(cause.retryAfterSeconds);
      if (cause instanceof ApiError && cause.code) setProblemCode(cause.code);
      setProblem(cause instanceof Error ? cause.message : "Could not send the verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyRegistrationCode(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ registrationToken: string }>(
        "/api/auth/register/verify-otp",
        { method: "POST", body: jsonBody({ email, code: otp }) }
      );
      setRegistrationToken(result.registrationToken);
      setRegisterStep("password");
      setOtp("");
      setMessage("Email verified. Choose a password to finish creating your account.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "That code could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  async function completeRegistration(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    if (password !== confirmPassword) { setProblem("Passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await api<{ user: PlatformUser }>(
        "/api/auth/register/complete",
        { method: "POST", body: jsonBody({ registrationToken, password }) }
      );
      acceptUser(result.user, "Your verified account is ready.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Account creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function requestResetCode(event?: FormEvent, stayOnReset = false) {
    event?.preventDefault();
    if (stayOnReset && resendWait > 0) return;
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ message: string; resendAfterSeconds?: number }>(
        "/api/auth/forgot-password",
        { method: "POST", body: jsonBody({ email }) }
      );
      setMessage(stayOnReset ? `${result.message} Check your spam folder if it is missing.` : result.message);
      setOtp("");
      setResendWait(result.resendAfterSeconds ?? 60);
      if (!stayOnReset) setForgotStep("reset");
    } catch (cause) {
      if (cause instanceof ApiError && cause.retryAfterSeconds) setResendWait(cause.retryAfterSeconds);
      setProblem(cause instanceof Error ? cause.message : "Could not request a reset code.");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    if (password !== confirmPassword) { setProblem("Passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await api<{ user: PlatformUser }>(
        "/api/auth/reset-password",
        { method: "POST", body: jsonBody({ email, code: otp, newPassword: password }) }
      );
      acceptUser(result.user, "Your password was reset and you are signed in.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyAdminCode(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ user: PlatformUser }>(
        "/api/auth/admin/verify-2fa",
        { method: "POST", body: jsonBody({ email, code: otp }) }
      );
      acceptUser(result.user, "Administrator sign-in verified.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Administrator verification failed.");
    } finally {
      setBusy(false);
    }
  }

  const heading = view === "register"
    ? "Create your account"
    : view === "forgot"
      ? "Reset password"
      : view === "admin-2fa"
        ? "Verify administrator"
        : "Sign in";

  const useOtpRegistration = emailVerificationEnabled === true;

  return (
    <section className="account-page">
      {unavailable && <InlineNotice tone="warning">The account server is temporarily unavailable. Please try again in a moment.</InlineNotice>}

      {user ? (
        <>
          <div className="section-heading">
            <h1>Welcome, {user.displayName}</h1>
            <p>Your profile, saved history, and streak stay synced across sessions.</p>
          </div>
          <div className="account-grid">
            <div className="panel account-card">
              <div className="account-card-icon"><UserRound size={20} /></div>
              <h2>{user.displayName}</h2>
              <p>{user.email}</p>
              <div className="account-pills"><span>{user.role.replace("_", " ")}</span></div>
            </div>
            <div className="panel account-card">
              <div className="account-card-icon"><ShieldCheck size={20} /></div>
              <h2>Workspace access</h2>
              <p>Practice, exams, lessons, games, and progress analytics are active on your account.</p>
            </div>
          </div>
        </>
      ) : (
        <div className="auth-shell">
          <aside className="auth-aside" aria-label="About Typkira">
            <div className="auth-aside-brand">Typkira</div>
            <h1>Build faster, cleaner typing in English & Hindi.</h1>
            <p>One focused workspace for touch-typing lessons, timed speed drills, government exam simulators, and progress analytics.</p>
            <ul className="auth-highlights">
              <li><CheckCircle2 size={17} /><span>Interactive home-row lessons with real finger placement</span></li>
              <li><CheckCircle2 size={17} /><span>English QWERTY, Hindi Mangal (InScript), and Kruti Dev 010</span></li>
              <li><CheckCircle2 size={17} /><span>148+ central and state typing exam profiles</span></li>
              <li><CheckCircle2 size={17} /><span>Offline-ready practice that syncs automatically</span></li>
            </ul>
          </aside>

          <div className="auth-card">
            <div className="auth-card-head">
              <h2>{heading}</h2>
              <p>
                {view === "register"
                  ? "Create a free account to save your streak, daily goal, and exam results."
                  : view === "forgot"
                    ? "Enter your account email to receive a reset code."
                    : view === "admin-2fa"
                      ? `Enter the 6-digit security code sent to ${email}.`
                      : "Sign in to continue your streak and saved practice."}
              </p>
            </div>

            {(view === "login" || view === "register") && (
              <div className="auth-tabs" role="tablist" aria-label="Account access">
                <button
                  role="tab"
                  aria-selected={view === "login"}
                  className={view === "login" ? "auth-tab selected" : "auth-tab"}
                  onClick={() => { clearNotices(); setView("login"); }}
                  type="button"
                >
                  Sign in
                </button>
                <button
                  role="tab"
                  aria-selected={view === "register"}
                  className={view === "register" ? "auth-tab selected" : "auth-tab"}
                  onClick={() => { clearNotices(); setView("register"); setRegisterStep("details"); }}
                  type="button"
                >
                  Create account
                </button>
              </div>
            )}

            {view === "login" && (
              <form className="account-form" onSubmit={submitLogin}>
                <label>
                  Email address
                  <input autoComplete="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
                </label>
                <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
                <div className="auth-form-row">
                  <button type="button" className="auth-inline-link" onClick={() => { clearNotices(); setView("forgot"); setForgotStep("request"); }}>
                    Forgot password?
                  </button>
                  <button type="button" className="auth-inline-link" onClick={() => { clearNotices(); setView("register"); setRegisterStep("details"); }}>
                    New here? Create account
                  </button>
                </div>
                {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                {problemCode === "ACCOUNT_NOT_FOUND" && (
                  <p className="auth-step-note">
                    New to Typkira?{" "}
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => { clearNotices(); setView("register"); setRegisterStep("details"); }}
                    >
                      Create an account with {email || "this email"}
                    </button>
                  </p>
                )}
                {problemCode === "INCORRECT_PASSWORD" && (
                  <p className="auth-step-note">
                    Wrong password entered for this account.{" "}
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => { clearNotices(); setView("forgot"); setForgotStep("request"); }}
                    >
                      Forgot password? Reset it
                    </button>
                  </p>
                )}
                {message && <InlineNotice tone="success">{message}</InlineNotice>}
                <button className="primary-button auth-submit" type="submit" disabled={busy || loading || unavailable}>
                  {busy ? "Signing in…" : <><LogIn size={16} /> Sign in</>}
                </button>
              </form>
            )}

            {view === "register" && !useOtpRegistration && (
              <form className="account-form" onSubmit={registerDirectly}>
                <label>
                  Full name
                  <input autoComplete="name" placeholder="Your name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={60} required />
                </label>
                <label>
                  Email address
                  <input autoComplete="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
                </label>
                <PasswordField label="Password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} strength />
                <PasswordField label="Confirm password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={setConfirmPassword} />
                {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                {problemCode === "EMAIL_IN_USE" && (
                  <p className="auth-step-note">
                    This email already has an account.{" "}
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => { clearNotices(); setView("login"); }}
                    >
                      Sign in with {email || "this email"}
                    </button>
                  </p>
                )}
                {message && <InlineNotice tone="success">{message}</InlineNotice>}
                <button className="primary-button auth-submit" type="submit" disabled={busy || loading || unavailable}>
                  {busy ? "Creating account…" : <><UserRound size={16} /> Create account</>}
                </button>
                <div className="auth-form-row auth-form-row--center">
                  <button type="button" className="auth-inline-link" onClick={() => { clearNotices(); setView("login"); }}>
                    Already have an account? Sign in
                  </button>
                </div>
              </form>
            )}

            {view === "register" && useOtpRegistration && (
              <>
                {registerStep === "details" && (
                  <form className="account-form" onSubmit={requestRegistrationCode}>
                    <p className="auth-step-note">Step 1 of 3 · Verify your email before creating the account.</p>
                    <label>Display name<input autoComplete="name" placeholder="Your name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={60} required /></label>
                    <label>Email address<input autoComplete="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
                    {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                    {problemCode === "EMAIL_IN_USE" && (
                      <p className="auth-step-note">
                        This email already has an account.{" "}
                        <button
                          type="button"
                          className="auth-inline-link"
                          onClick={() => { clearNotices(); setView("login"); }}
                        >
                          Sign in with {email || "this email"}
                        </button>
                      </p>
                    )}
                    {message && <InlineNotice tone="success">{message}</InlineNotice>}
                    <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>
                      {busy ? "Sending code…" : "Send verification code"}
                    </button>
                  </form>
                )}
                {registerStep === "verify" && (
                  <form className="account-form" onSubmit={verifyRegistrationCode}>
                    <p className="auth-step-note">Step 2 of 3 · Enter the 6-digit code sent to {email}.</p>
                    <label>Verification code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
                    {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                    {message && <InlineNotice tone="success">{message}</InlineNotice>}
                    <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>
                      {busy ? "Checking code…" : "Verify email"}
                    </button>
                    <ResendCodeRow
                      busy={busy}
                      waitSeconds={resendWait}
                      onResend={() => void requestRegistrationCode(undefined, true)}
                      secondaryLabel="Use different email"
                      onSecondary={() => { setRegisterStep("details"); setResendWait(0); clearNotices(); }}
                    />
                  </form>
                )}
                {registerStep === "password" && (
                  <form className="account-form" onSubmit={completeRegistration}>
                    <p className="auth-step-note">Step 3 of 3 · Email verified. Set your password.</p>
                    <PasswordField label="Password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} strength />
                    <PasswordField label="Confirm password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={setConfirmPassword} />
                    {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                    {message && <InlineNotice tone="success">{message}</InlineNotice>}
                    <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>
                      {busy ? "Creating account…" : <><UserRound size={16} /> Create account</>}
                    </button>
                  </form>
                )}
              </>
            )}

            {view === "forgot" && (
              <form className="account-form" onSubmit={forgotStep === "request" ? requestResetCode : resetPassword}>
                <button type="button" className="auth-back-link" onClick={() => { clearNotices(); setView("login"); }}>
                  <ArrowLeft size={14} /> Back to sign in
                </button>
                {emailVerificationEnabled === false && (
                  <InlineNotice tone="warning">
                    Password reset emails require SMTP setup on the server. If you are testing locally, create a new account or contact the site admin.
                  </InlineNotice>
                )}
                {forgotStep === "request" ? (
                  <label>Email address<input autoComplete="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
                ) : (
                  <>
                    <p className="auth-step-note">Enter the 6-digit code sent to {email}, then choose a new password.</p>
                    <label>Reset code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
                    <PasswordField label="New password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} strength />
                    <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={setConfirmPassword} />
                  </>
                )}
                {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                {message && <InlineNotice tone="success">{message}</InlineNotice>}
                <button className="primary-button auth-submit" disabled={busy || loading || unavailable || (forgotStep === "request" && emailVerificationEnabled !== true)}>
                  {busy ? "Please wait…" : forgotStep === "request" ? "Send reset code" : "Set new password"}
                </button>
                {forgotStep === "reset" && (
                  <ResendCodeRow
                    busy={busy}
                    waitSeconds={resendWait}
                    onResend={() => void requestResetCode(undefined, true)}
                    secondaryLabel="Use different email"
                    onSecondary={() => { setForgotStep("request"); setOtp(""); setResendWait(0); clearNotices(); }}
                  />
                )}
              </form>
            )}

            {view === "admin-2fa" && (
              <form className="account-form" onSubmit={verifyAdminCode}>
                <label>Administrator security code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
                {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
                {message && <InlineNotice tone="success">{message}</InlineNotice>}
                <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>
                  {busy ? "Verifying…" : <><ShieldCheck size={16} /> Verify administrator</>}
                </button>
                <ResendCodeRow
                  busy={busy}
                  waitSeconds={resendWait}
                  onResend={() => void resendAdminCode()}
                  secondaryLabel="Cancel sign in"
                  onSecondary={() => { clearNotices(); setView("login"); setOtp(""); setAdminChallengeToken(""); setResendWait(0); }}
                />
              </form>
            )}

            {googleClientId && (
              <div className={"auth-google-area " + (view === "login" || view === "register" ? "" : "auth-google-hidden")}>
                <div className="auth-divider"><span>or continue with</span></div>
                <div className="auth-google-button" ref={googleButtonRef} />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
interface Plan {
  id: string;
  name: string;
  description: string;
  amountPaise: number;
  currency: string;
  period: "weekly" | "monthly" | "yearly";
  intervalCount: number;
  features: string[];
  isActive: boolean;
  isFirstWeekPromo: boolean;
}

interface PlanResponse {
  plans: Plan[];
  billing: { configured: boolean; keyId: string | null };
}

interface CheckoutResponse {
  subscriptionId: string;
  keyId: string;
  name: string;
  amountPaise: number;
  currency: string;
  period: string;
  user: { name: string; email: string };
}

interface FirstWeekOrderResponse {
  orderId: string;
  keyId: string;
  name: string;
  amountPaise: number;
  currency: string;
  user: { name: string; email: string };
}

interface RazorpayResult {
  razorpay_payment_id?: string;
  razorpay_subscription_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

interface RazorpayCheckout {
  open: () => void;
  on: (event: string, callback: (response: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckout;
  }
}

async function loadRazorpayCheckout() {
  if (window.Razorpay) return true;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Payment checkout could not be loaded.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpayCheckout = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Payment checkout could not be loaded."));
    document.body.appendChild(script);
  });
  return Boolean(window.Razorpay);
}

export function PricingPage() {
  const { user, refresh } = useAuth();
  const [data, setData] = useState<PlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState("");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let alive = true;
    api<PlanResponse>("/api/plans").then((result) => { if (alive) setData(result); }).catch((cause) => { if (alive) setProblem(cause instanceof Error ? cause.message : "Plans could not be loaded."); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  async function subscribe(plan: Plan) {
    if (!user) { setProblem("Sign in before choosing a plan."); return; }
    setBusyPlan(plan.id);
    setProblem("");
    setMessage("");
    try {
      const ready = await loadRazorpayCheckout();
      if (!ready || !window.Razorpay) throw new Error("Payment checkout did not load. Check your connection and retry.");
      const order = plan.isFirstWeekPromo
        ? await api<FirstWeekOrderResponse>("/api/billing/create-first-week-order", { method: "POST", body: jsonBody({ planId: plan.id }) })
        : await api<CheckoutResponse>("/api/billing/create-subscription", { method: "POST", body: jsonBody({ planId: plan.id }) });
      const checkout = new window.Razorpay({
        key: order.keyId,
        ...( "orderId" in order ? { order_id: order.orderId } : { subscription_id: order.subscriptionId }),
        name: "Typkira",
        description: `${order.name} · ${"orderId" in order ? "one-time · 7 days" : order.period}`,
        prefill: { name: order.user.name, email: order.user.email },
        theme: { color: "#6958e8" },
        handler: async (response: RazorpayResult) => {
          try {
            const result = "orderId" in order
              ? await api<{ status: string; awaitingWebhook: boolean }>("/api/billing/verify-first-week-order", {
                method: "POST",
                body: jsonBody({ orderId: order.orderId, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature }),
              })
              : await api<{ status: string; awaitingWebhook: boolean }>("/api/billing/verify", {
                method: "POST",
                body: jsonBody({ subscriptionId: response.razorpay_subscription_id, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature }),
              });
            await refresh();
            setMessage(result.awaitingWebhook ? "Payment authorization verified. Your access will activate after Razorpay confirms capture." : "Payment verified and your plan is active.");
          } catch (cause) {
            setProblem(cause instanceof Error ? cause.message : "Payment verification failed. Contact support with your payment ID.");
          } finally { setBusyPlan(""); }
        },
        modal: { ondismiss: () => setBusyPlan("") },
      });
      checkout.on("payment.failed", (event) => {
        setProblem(event.error?.description || "Payment did not complete. You can try again.");
        setBusyPlan("");
      });
      checkout.open();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not start payment.");
      setBusyPlan("");
    }
  }

  return (
    <section className="account-page">
      <div className="section-heading"><div className="eyebrow">PLANS & BILLING</div><h1>Choose your plan</h1><p>Payment access is granted only after the server verifies the payment and receives a valid provider event.</p></div>
      {!data?.billing.configured && <InlineNotice tone="warning">Razorpay is not configured yet. The site admin must add test keys and a webhook secret to the server environment before checkout can open.</InlineNotice>}
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
      {message && <InlineNotice tone="success">{message}</InlineNotice>}
      {loading ? <div className="panel account-empty">Loading plans…</div> : !data?.plans.length ? <div className="panel account-empty">No plans are published yet. The administrator can create them in the admin panel.</div> : (
        <div className="plan-grid">
          {data.plans.map((plan) => (
            <article className={`panel plan-card ${user?.entitlement.planId === plan.id ? "plan-current" : ""}`} key={plan.id}>
              {user?.entitlement.planId === plan.id && <span className="plan-current-label"><CheckCircle2 size={13} /> CURRENT PLAN</span>}
              <div className="eyebrow">TYPKIRA {plan.amountPaise === 0 ? "FREE" : "MEMBERSHIP"}</div>
              <h2>{plan.name}</h2>
              <p>{plan.description || "Typing practice and progress for your learning goals."}</p>
              <div className="plan-price">{plan.amountPaise === 0 ? "Free" : `₹${(plan.amountPaise / 100).toLocaleString("en-IN")}`}<small>{plan.amountPaise > 0 ? plan.isFirstWeekPromo ? " / one-time · 7 days" : ` / ${plan.intervalCount > 1 ? `${plan.intervalCount} ` : ""}${plan.period}` : " forever"}</small></div>
              {plan.isFirstWeekPromo && <p className="plan-note">One-time offer per account. No automatic renewal; choose Weekly separately after 7 days.</p>}
              {plan.features.length > 0 && <ul>{plan.features.map((feature) => <li key={feature}><CheckCircle2 size={14} /> {feature}</li>)}</ul>}
              {plan.amountPaise === 0 ? <span className="plan-note">Available to every account</span> : <button className="primary-button plan-button" disabled={!user || !data.billing.configured || Boolean(busyPlan) || user.entitlement.planId === plan.id} onClick={() => void subscribe(plan)}>{busyPlan === plan.id ? "Opening checkout…" : user?.entitlement.planId === plan.id ? "Current plan" : !user ? "Sign in to subscribe" : "Continue to payment"}<CreditCard size={15} /></button>}
            </article>
          ))}
        </div>
      )}
      {!user && <p className="account-smallprint"><a href="/account">Sign in or create an account</a> before subscribing. Your payment details are handled by Razorpay checkout.</p>}
    </section>
  );
}

interface AccountData {
  user: PlatformUser;
  subscriptions: Array<{ id: string; status: string; plan_name: string; amount_paise: number; currency: string; period: string; current_end?: number | null; cancel_at_cycle_end: boolean; created_at: string; is_promo?: boolean }>;
  feedback: Array<{ id: string; category: string; message: string; status: string; created_at: string }>;
}

export function AccountSettingsPage() {
  const { user, setUser, logout } = useAuth();
  const userId = user?.id;
  const [account, setAccount] = useState<AccountData | null>(null);
  const [feedbackCategory, setFeedbackCategory] = useState("Suggestion");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [pwMode, setPwMode] = useState<"change" | "forgot-request" | "forgot-reset">("change");
  const [pwOtp, setPwOtp] = useState("");
  const [pwResendWait, setPwResendWait] = useState(0);
  const [pwProblem, setPwProblem] = useState("");
  const [pwProblemCode, setPwProblemCode] = useState<string | null>(null);
  const [pwMessage, setPwMessage] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [emailResetEnabled, setEmailResetEnabled] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl || null);
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(user?.reminderEnabled ?? getLocalReminderSettings().enabled));
  const [reminderTime, setReminderTime] = useState(user?.reminderTime || getLocalReminderSettings().time || "20:00");
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(getNotificationPermission());
  const [showOnboarding, setShowOnboarding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function toggleEditProfile() {
    if (!editingProfile && user) {
      setDisplayName(user.displayName);
      setPhone(user.phone || "");
      setAvatarUrl(user.avatarUrl || null);
    }
    setEditingProfile((prev) => !prev);
  }

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    api<AccountData>("/api/account").then((result) => { if (alive) setAccount(result); }).catch((cause) => { if (alive) setProblem(cause instanceof Error ? cause.message : "Account data could not be loaded."); });
    api<{ emailVerificationEnabled: boolean }>("/api/auth/config")
      .then((config) => { if (alive) setEmailResetEnabled(Boolean(config.emailVerificationEnabled)); })
      .catch(() => { if (alive) setEmailResetEnabled(false); });
    return () => { alive = false; };
  }, [userId]);

  useEffect(() => {
    if (pwResendWait <= 0) return;
    const timer = window.setTimeout(() => setPwResendWait((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [pwResendWait]);

  async function handleAvatarUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProblem("");
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setEditingProfile(true);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not process image.");
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setProblem(""); setMessage("");
    try {
      const result = await api<{ user: PlatformUser }>("/api/account/profile", {
        method: "PATCH",
        body: jsonBody({
          displayName: displayName.trim(),
          phone: phone.trim(),
          avatarUrl,
        }),
      });
      setUser(result.user);
      setEditingProfile(false);
      setMessage("Profile updated.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function saveReminders(nextEnabled: boolean, nextTime: string) {
    setBusy(true); setProblem(""); setMessage("");
    try {
      if (nextEnabled && notificationsSupported()) {
        const permission = await requestNotificationPermission();
        setNotificationPermission(permission);
        if (permission !== "granted") {
          setProblem("Allow browser notifications in your site settings to receive streak and daily goal alerts.");
          setBusy(false);
          return;
        }
      }
      saveLocalReminderSettings(nextEnabled, nextTime);
      setReminderEnabled(nextEnabled);
      setReminderTime(nextTime);
      const result = await api<{ user: PlatformUser }>("/api/account/profile", {
        method: "PATCH",
        body: jsonBody({ reminderEnabled: nextEnabled, reminderTime: nextTime }),
      });
      setUser(result.user);
      setMessage(nextEnabled ? `Daily goal and streak reminders set for ${nextTime}.` : "Practice reminders turned off.");
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not save reminder settings.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTestNotification() {
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission !== "granted") {
      setProblem("Enable browser notifications first to preview an alert.");
      return;
    }
    const ok = await showAppNotification(
      "Typkira Reminder Active",
      "You'll receive daily goal and streak reminders so you never miss a practice day.",
      "typkira-test-reminder",
    );
    if (ok) setMessage("Test notification sent.");
    else setProblem("Your browser blocked the test notification.");
  }

  async function setVisibility(value: boolean) {
    setBusy(true); setProblem("");
    try {
      const result = await api<{ user: PlatformUser }>("/api/account/preferences", { method: "PATCH", body: jsonBody({ leaderboardPublic: value }) });
      setUser(result.user); setMessage(value ? "Your profile can now appear on the public leaderboard." : "Your public leaderboard profile is hidden.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Privacy setting could not be saved."); }
    finally { setBusy(false); }
  }

  async function sendFeedback(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setMessage("");
    try {
      await api("/api/feedback", { method: "POST", body: jsonBody({ category: feedbackCategory, message: feedbackMessage }) });
      setFeedbackMessage(""); setMessage("Feedback sent to the admin team.");
      setAccount(await api<AccountData>("/api/account"));
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Feedback could not be sent."); }
    finally { setBusy(false); }
  }

  function clearPwNotices() {
    setPwProblem("");
    setPwProblemCode(null);
    setPwMessage("");
  }

  function openForgotPasswordInAccount() {
    clearPwNotices();
    setOldPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
    setPwOtp("");
    setPwMode("forgot-request");
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    clearPwNotices();
    if (newPassword.length < 8) {
      setPwProblem("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwProblem("New password and confirm password do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await api("/api/auth/password", { method: "POST", body: jsonBody({ oldPassword, newPassword }) });
      setOldPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPwMessage("Password changed successfully. Other signed-in sessions were closed.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.code) setPwProblemCode(cause.code);
      setPwProblem(cause instanceof Error ? cause.message : "Incorrect current password or password could not be changed.");
    } finally {
      setPwBusy(false);
    }
  }

  async function requestInAccountResetCode(event?: FormEvent, stayOnReset = false) {
    event?.preventDefault();
    if (!user?.email) return;
    if (stayOnReset && pwResendWait > 0) return;
    clearPwNotices();
    setPwBusy(true);
    try {
      const result = await api<{ message: string; resendAfterSeconds?: number }>(
        "/api/auth/forgot-password",
        { method: "POST", body: jsonBody({ email: user.email }) },
      );
      setPwOtp("");
      setPwResendWait(result.resendAfterSeconds ?? 60);
      setPwMessage(stayOnReset ? `${result.message} Check your spam folder if it is missing.` : result.message);
      if (!stayOnReset) setPwMode("forgot-reset");
    } catch (cause) {
      if (cause instanceof ApiError && cause.retryAfterSeconds) setPwResendWait(cause.retryAfterSeconds);
      setPwProblem(cause instanceof Error ? cause.message : "Could not send the reset code.");
    } finally {
      setPwBusy(false);
    }
  }

  async function resetInAccountPassword(event: FormEvent) {
    event.preventDefault();
    if (!user?.email) return;
    clearPwNotices();
    if (newPassword.length < 8) {
      setPwProblem("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwProblem("New password and confirm password do not match.");
      return;
    }
    setPwBusy(true);
    try {
      const result = await api<{ user: PlatformUser }>(
        "/api/auth/reset-password",
        { method: "POST", body: jsonBody({ email: user.email, code: pwOtp, newPassword }) },
      );
      setUser(result.user);
      setPwOtp("");
      setOldPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPwResendWait(0);
      setPwMode("change");
      setPwMessage("Password reset successfully. Other signed-in sessions were closed.");
    } catch (cause) {
      setPwProblem(cause instanceof Error ? cause.message : "Password reset failed. Check the 6-digit code and try again.");
    } finally {
      setPwBusy(false);
    }
  }

  if (!user) return <AuthPage />;
  return (
    <section className="account-page">
      <div className="section-heading">
        <h1>Account</h1>
        <p>Manage your profile, typing level, reminders, and privacy.</p>
      </div>
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
      {message && <InlineNotice tone="success">{message}</InlineNotice>}

      <div className="panel tf-profile-card">
        <div className="tf-profile-top">
          <div className="tf-profile-identity">
            <div className="tf-avatar-wrap">
              <UserAvatar avatarUrl={editingProfile ? avatarUrl : user.avatarUrl} name={displayName || user.displayName} size={76} />
              <button
                type="button"
                className="tf-avatar-edit-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Upload profile picture"
                aria-label="Upload profile picture"
              >
                <Camera size={15} />
              </button>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleAvatarUpload(event)} />
            </div>
            <div>
              <h2>{user.displayName}</h2>
              <p className="tf-profile-meta">
                {user.email}
                {user.phone ? ` · ${user.phone}` : ""}
              </p>
              <p className="tf-profile-levels">
                {user.preferredLanguages?.includes("english") && (
                  <span>English: <strong>{user.englishLevel || "Not set"}</strong>{user.englishBaselineWpm ? ` (${user.englishBaselineWpm} WPM)` : ""}</span>
                )}
                {user.preferredLanguages?.includes("hindi") && (
                  <span>Hindi: <strong>{user.hindiLevel || "Not set"}</strong>{user.hindiBaselineWpm ? ` (${user.hindiBaselineWpm} WPM)` : ""}</span>
                )}
              </p>
            </div>
          </div>
          <div className="tf-profile-actions">
            <button type="button" className="secondary-button" onClick={() => setShowOnboarding(true)}>
              Update skill level
            </button>
            <button type="button" className="secondary-button" onClick={toggleEditProfile}>
              <Pencil size={15} /> {editingProfile ? "Cancel" : "Edit profile"}
            </button>
            <button type="button" className="secondary-button" onClick={() => void logout()}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>

        {editingProfile && (
          <form className="tf-profile-form" onSubmit={saveProfile}>
            <div className="tf-profile-form-grid">
              <label>
                Display name
                <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={60} required />
              </label>
              <label>
                Phone number <span className="tf-optional">(optional)</span>
                <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={20} placeholder="+91 98765 43210" />
              </label>
            </div>

            <div className="tf-avatar-picker-block">
              <div className="tf-avatar-picker-head">
                <strong>Choose a default character or upload your photo</strong>
                {avatarUrl && (
                  <button type="button" className="auth-inline-link" onClick={() => setAvatarUrl(null)}>
                    <Trash2 size={13} /> Reset to initials
                  </button>
                )}
              </div>
              <div className="tf-avatar-preset-grid">
                {PRESET_AVATARS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`tf-preset-choice ${avatarUrl === preset.id ? "selected" : ""}`}
                    onClick={() => setAvatarUrl(preset.id)}
                    title={preset.label}
                  >
                    <UserAvatar avatarUrl={preset.id} name={preset.label} size={44} />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="tf-profile-form-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? "Saving…" : "Save profile"}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="settings-grid account-settings-grid">
        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><Bell size={20} /></div>
          <h3>Streak & Daily Goal Alerts</h3>
          <p>Get reminded outside the app before your daily goal or streak expires.</p>
          <label className="account-toggle">
            <input
              type="checkbox"
              checked={reminderEnabled}
              disabled={busy}
              onChange={(event) => void saveReminders(event.target.checked, reminderTime)}
            />
            <span>Enable browser notifications</span>
          </label>
          <div className="tf-reminder-row">
            <label>
              Reminder time
              <input
                type="time"
                value={reminderTime}
                disabled={busy}
                onChange={(event) => {
                  const val = event.target.value;
                  setReminderTime(val);
                  if (reminderEnabled) void saveReminders(true, val);
                }}
              />
            </label>
            <button type="button" className="secondary-button" onClick={() => void sendTestNotification()}>
              Test alert
            </button>
          </div>
          {notificationPermission === "denied" && (
            <small className="tf-muted-note">Notifications are blocked in your browser settings.</small>
          )}
        </div>

        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><ShieldCheck size={20} /></div>
          <h3>Public leaderboard</h3>
          <p>Your avatar, display name, and best WPM appear only if you opt in.</p>
          <label className="account-toggle">
            <input type="checkbox" checked={user.leaderboardPublic} disabled={busy} onChange={(event) => void setVisibility(event.target.checked)} />
            <span>Show my profile on leaderboards</span>
          </label>
        </div>

        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><LockKeyhole size={20} /></div>
          <h3>{pwMode === "change" ? "Change password" : "Reset password via email"}</h3>
          {pwMode === "change" && (
            <form className="account-form compact-form" onSubmit={changePassword}>
              <PasswordField label="Current password" autoComplete="current-password" value={oldPassword} onChange={setOldPassword} />
              <div className="auth-form-row">
                <button type="button" className="auth-inline-link" onClick={openForgotPasswordInAccount}>
                  Forgot current password?
                </button>
              </div>
              <PasswordField label="New password" autoComplete="new-password" minLength={8} value={newPassword} onChange={setNewPassword} strength />
              <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} value={confirmNewPassword} onChange={setConfirmNewPassword} />
              {pwProblem && (
                <InlineNotice tone="error">
                  {pwProblem}
                </InlineNotice>
              )}
              {(pwProblemCode === "INCORRECT_CURRENT_PASSWORD" || pwProblem.toLowerCase().includes("incorrect")) && (
                <p className="auth-step-note">
                  Don&apos;t remember your current password?{" "}
                  <button type="button" className="auth-inline-link" onClick={openForgotPasswordInAccount}>
                    Forgot password? Reset via email code
                  </button>
                </p>
              )}
              {pwMessage && <InlineNotice tone="success">{pwMessage}</InlineNotice>}
              <button className="secondary-button" disabled={pwBusy}>
                {pwBusy ? "Updating…" : "Update password"}
              </button>
            </form>
          )}
          {pwMode === "forgot-request" && (
            <form className="account-form compact-form" onSubmit={(event) => void requestInAccountResetCode(event, false)}>
              <button
                type="button"
                className="auth-back-link"
                onClick={() => { clearPwNotices(); setPwMode("change"); }}
              >
                <ArrowLeft size={14} /> Back to change password
              </button>
              <p className="auth-step-note">
                We&apos;ll send a 6-digit reset code to <strong>{user.email}</strong> so you can set a new password without your old one.
              </p>
              {emailResetEnabled === false && (
                <InlineNotice tone="warning">
                  Email reset codes require Gmail API (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN), RESEND_API_KEY (with EMAIL_FROM), or SMTP settings on the server.
                </InlineNotice>
              )}
              {pwProblem && <InlineNotice tone="error">{pwProblem}</InlineNotice>}
              {pwMessage && <InlineNotice tone="success">{pwMessage}</InlineNotice>}
              <button className="secondary-button" disabled={pwBusy || emailResetEnabled !== true}>
                {pwBusy ? "Sending code…" : "Send reset code"}
              </button>
            </form>
          )}
          {pwMode === "forgot-reset" && (
            <form className="account-form compact-form" onSubmit={resetInAccountPassword}>
              <button
                type="button"
                className="auth-back-link"
                onClick={() => { clearPwNotices(); setPwMode("change"); }}
              >
                <ArrowLeft size={14} /> Back to change password
              </button>
              <p className="auth-step-note">
                Enter the 6-digit code sent to <strong>{user.email}</strong> and choose a new password.
              </p>
              <label>
                Reset code
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={pwOtp}
                  onChange={(event) => setPwOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                />
              </label>
              <PasswordField label="New password" autoComplete="new-password" minLength={8} value={newPassword} onChange={setNewPassword} strength />
              <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} value={confirmNewPassword} onChange={setConfirmNewPassword} />
              {pwProblem && <InlineNotice tone="error">{pwProblem}</InlineNotice>}
              {pwMessage && <InlineNotice tone="success">{pwMessage}</InlineNotice>}
              <button className="secondary-button" disabled={pwBusy}>
                {pwBusy ? "Resetting…" : "Set new password"}
              </button>
              <ResendCodeRow
                busy={pwBusy}
                waitSeconds={pwResendWait}
                onResend={() => void requestInAccountResetCode(undefined, true)}
                secondaryLabel="Cancel"
                onSecondary={() => { clearPwNotices(); setPwOtp(""); setPwResendWait(0); setPwMode("change"); }}
              />
            </form>
          )}
        </div>

        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><CircleAlert size={20} /></div>
          <h3>Send feedback</h3>
          <form className="account-form compact-form" onSubmit={sendFeedback}>
            <label>Category<select value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value)}><option>Suggestion</option><option>Bug report</option><option>Exam content correction</option><option>Other</option></select></label>
            <label>Message<textarea rows={3} minLength={10} maxLength={4000} value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} required /></label>
            <button className="secondary-button" disabled={busy}>Send feedback</button>
          </form>
        </div>
      </div>

      <div className="panel account-card account-feedback-history">
        <h3>Recent feedback</h3>
        {account?.feedback.length ? account.feedback.map((item) => (
          <div className="feedback-row" key={item.id}>
            <div><strong>{item.category}</strong><small>{new Date(item.created_at).toLocaleString()}</small><p>{item.message}</p></div>
            <span className="status-tag">{item.status}</span>
          </div>
        )) : <p>No feedback submitted yet.</p>}
      </div>

      <OnboardingModal
        open={showOnboarding}
        initialUser={user}
        onSkip={() => setShowOnboarding(false)}
        onComplete={(updated) => {
          setUser(updated);
          setShowOnboarding(false);
          setMessage("Typing languages and skill levels updated.");
        }}
      />
    </section>
  );
}

export function InlineNotice({ tone, children }: { tone: "success" | "warning" | "error"; children: React.ReactNode }) {
  return <div className={`account-notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{tone === "success" ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}<span>{children}</span></div>;
}
