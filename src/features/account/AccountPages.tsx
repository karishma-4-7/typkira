import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, CircleAlert, CreditCard, Eye, EyeOff, LockKeyhole, LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { api, jsonBody, type PlatformUser } from "../../api/client";
import { postAuthDestination } from "./authNavigation";
import { useAuth } from "./useAuth";
import { getPasswordStrength } from "./passwordStrength";
import "./account.css";

type AuthView = "login" | "register" | "forgot" | "admin-2fa";
type RegisterStep = "details" | "verify" | "password";
type ForgotStep = "request" | "reset";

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
  const [view, setView] = useState<AuthView>("login");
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
  const [busy, setBusy] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [emailVerificationEnabled, setEmailVerificationEnabled] = useState<boolean | null>(null);
  const [resendWait, setResendWait] = useState(0);
  const [adminLoginMethod, setAdminLoginMethod] = useState<"password" | "google">("password");
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleLoginRef = useRef<(idToken: string) => void>(() => {});

  function clearNotices() { setProblem(""); setMessage(""); }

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
      const result = await api<{ user?: PlatformUser; requiresTwoFactor?: boolean; email?: string; message?: string }>(
        "/api/auth/google-sync",
        { method: "POST", body: jsonBody({ idToken }) }
      );
      if (result.requiresTwoFactor) {
        setEmail(result.email || "");
        setView("admin-2fa");
        setAdminLoginMethod("google");
        setOtp("");
        setResendWait(60);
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
      const result = await api<{ user?: PlatformUser; requiresTwoFactor?: boolean; email?: string; message?: string }>(
        "/api/auth/login",
        { method: "POST", body: jsonBody({ email, password }) }
      );
      if (result.requiresTwoFactor) {
        setEmail(result.email || email);
        setView("admin-2fa");
        setAdminLoginMethod("password");
        setOtp("");
        setResendWait(60);
        setMessage(result.message || "Enter the administrator security code sent to your email.");
      } else if (result.user) {
        acceptUser(result.user, "You are signed in.");
      } else {
        setProblem("The account service did not finish signing in.");
      }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not complete sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function resendAdminCode() {
    if (adminLoginMethod !== "password" || !password || resendWait > 0) return;
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ user?: PlatformUser; requiresTwoFactor?: boolean; email?: string; message?: string }>(
        "/api/auth/login",
        { method: "POST", body: jsonBody({ email, password }) }
      );
      if (result.requiresTwoFactor) {
        setEmail(result.email || email);
        setResendWait(60);
        setMessage(`${result.message || "A new administrator security code was sent."} Check your spam folder if it is missing.`);
      } else if (result.user) {
        acceptUser(result.user, "You are signed in.");
      } else {
        setProblem("The account service did not finish signing in.");
      }
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Could not resend the administrator code.");
    } finally {
      setBusy(false);
    }
  }

  async function requestRegistrationCode(event?: FormEvent, stayOnVerify = false) {
    event?.preventDefault();
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ message: string }>(
        "/api/auth/register/request-otp",
        { method: "POST", body: jsonBody({ displayName, email }) }
      );
      setMessage(result.message);
      setOtp("");
      setResendWait(60);
      if (!stayOnVerify) setRegisterStep("verify");
    } catch (cause) {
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

  async function requestResetCode(event: FormEvent) {
    event.preventDefault();
    clearNotices();
    setBusy(true);
    try {
      const result = await api<{ message: string }>(
        "/api/auth/forgot-password",
        { method: "POST", body: jsonBody({ email }) }
      );
      setMessage(result.message);
      setOtp("");
      setForgotStep("reset");
    } catch (cause) {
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
      ? "Reset your password"
      : view === "admin-2fa"
        ? "Verify administrator sign-in"
        : "Sign in";

  return (
    <section className="account-page">
      <div className="section-heading">
        <div className="eyebrow">YOUR TYPEFORGE ACCOUNT</div>
        <h1>{user ? "Welcome, " + user.displayName : heading}</h1>
        <p>Manage your profile, progress sync, sign-in, and privacy.</p>
      </div>

      {unavailable && <InlineNotice tone="warning">The account server is unavailable. Start the API with <code>npm run dev</code> and check the server terminal.</InlineNotice>}

      {user ? (
        <div className="account-grid">
          <div className="panel account-card">
            <div className="account-card-icon"><UserRound size={20} /></div>
            <div className="eyebrow">ACCOUNT</div>
            <h2>{user.displayName}</h2>
            <p>{user.email}</p>
            <div className="account-pills"><span>{user.role.replace("_", " ")}</span><span>All features open</span></div>
          </div>
          <div className="panel account-card">
            <div className="account-card-icon"><ShieldCheck size={20} /></div>
            <div className="eyebrow">ACCESS</div>
            <h2>All features open</h2>
            <p>Practice, exams, lessons, games, and progress sync are available without a subscription.</p>
            <div className="account-feature-list">
              {user.entitlement.features.length ? user.entitlement.features.map((feature) => <span key={feature}>{feature}</span>) : <span>Core practice and games</span>}
            </div>
          </div>
        </div>
      ) : (
        <div className="panel auth-panel">
          {(view === "register" || view === "forgot") && emailVerificationEnabled === false && <InlineNotice tone="warning">Email codes are not configured on this server. The site administrator needs to set up Gmail SMTP or another verified email sender before accounts or password resets can be verified.</InlineNotice>}
          {(view === "login" || view === "register") && <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button className={view === "login" ? "auth-tab selected" : "auth-tab"} onClick={() => { clearNotices(); setView("login"); }} type="button">Sign in</button>
            <button className={view === "register" ? "auth-tab selected" : "auth-tab"} onClick={() => { clearNotices(); setView("register"); setRegisterStep("details"); }} type="button">Create account</button>
          </div>}

          {view === "login" && <form className="account-form" onSubmit={submitLogin}>
            <label>Email address<input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
            <PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
            <button type="button" className="auth-inline-link" onClick={() => { clearNotices(); setView("forgot"); setForgotStep("request"); }}>Forgot password?</button>
            {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
            <button className="primary-button auth-submit" type="submit" disabled={busy || loading || unavailable}>{busy ? "Please wait…" : <><LogIn size={16} /> Sign in</>}</button>
          </form>}

          {view === "register" && <>
            {registerStep === "details" && <form className="account-form" onSubmit={requestRegistrationCode}>
              <p className="auth-step-note">Step 1 of 3 · Verify your email before creating the account.</p>
              <label>Display name<input autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={60} required /></label>
              <label>Email address<input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
              {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
              <button className="primary-button auth-submit" disabled={busy || loading || unavailable || emailVerificationEnabled !== true}>{busy ? "Sending code…" : "Send verification code"}</button>
            </form>}
            {registerStep === "verify" && <form className="account-form" onSubmit={verifyRegistrationCode}>
              <p className="auth-step-note">Step 2 of 3 · Enter the 6-digit code sent to {email}.</p>
              <label>Email verification code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
              {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
              <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>{busy ? "Checking code…" : "Verify email"}</button>
              <button type="button" className="auth-inline-link" disabled={busy || resendWait > 0 || emailVerificationEnabled !== true} onClick={() => void requestRegistrationCode(undefined, true)}>{resendWait > 0 ? `Resend in ${resendWait}s` : "Resend verification code"}</button>
              <button type="button" className="auth-inline-link" disabled={busy} onClick={() => { setRegisterStep("details"); setResendWait(0); clearNotices(); }}>Use a different email</button>
            </form>}
            {registerStep === "password" && <form className="account-form" onSubmit={completeRegistration}>
              <p className="auth-step-note">Step 3 of 3 · Your email is verified.</p>
              <PasswordField label="Password" autoComplete="new-password" minLength={10} value={password} onChange={setPassword} strength />
              <PasswordField label="Confirm password" autoComplete="new-password" minLength={10} value={confirmPassword} onChange={setConfirmPassword} />
              {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
              <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>{busy ? "Creating account…" : <><UserRound size={16} /> Create account</>}</button>
            </form>}
          </>}

          {view === "forgot" && <form className="account-form" onSubmit={forgotStep === "request" ? requestResetCode : resetPassword}>
            <button type="button" className="auth-back-link" onClick={() => { clearNotices(); setView("login"); }}><ArrowLeft size={14} /> Back to sign in</button>
            {forgotStep === "request" ? <>
              <p className="auth-step-note">Enter your account email and we’ll send a one-time reset code.</p>
              <label>Email address<input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
            </> : <>
              <p className="auth-step-note">Enter the 6-digit code sent to {email}, then choose a new password.</p>
              <label>Reset code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
              <PasswordField label="New password" autoComplete="new-password" minLength={10} value={password} onChange={setPassword} strength />
              <PasswordField label="Confirm new password" autoComplete="new-password" minLength={10} value={confirmPassword} onChange={setConfirmPassword} />
            </>}
            {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
              <button className="primary-button auth-submit" disabled={busy || loading || unavailable || (forgotStep === "request" && emailVerificationEnabled !== true)}>{busy ? "Please wait…" : forgotStep === "request" ? "Send reset code" : "Set new password"}</button>
          </form>}

          {view === "admin-2fa" && <form className="account-form" onSubmit={verifyAdminCode}>
            <p className="auth-step-note">Password accepted. Enter the security code sent to {email} to continue.</p>
            <label>Administrator security code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
            {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
            <button className="primary-button auth-submit" disabled={busy || loading || unavailable}>{busy ? "Verifying…" : <><ShieldCheck size={16} /> Verify administrator</>}</button>
            {adminLoginMethod === "password" && <button type="button" className="auth-inline-link" disabled={busy || resendWait > 0 || !password} onClick={() => void resendAdminCode()}>{resendWait > 0 ? `Resend in ${resendWait}s` : "Resend administrator code"}</button>}
            <button type="button" className="auth-inline-link" onClick={() => { clearNotices(); setView("login"); setOtp(""); }}>Cancel sign in</button>
          </form>}

          {googleClientId && <div className={"auth-google-area " + (view === "login" || view === "register" ? "" : "auth-google-hidden")}>
            <div className="auth-divider"><span>or continue with</span></div>
            <div className="auth-google-button" ref={googleButtonRef} />
          </div>}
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
              <div className="eyebrow">TYPEFORGE {plan.amountPaise === 0 ? "FREE" : "MEMBERSHIP"}</div>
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
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    api<AccountData>("/api/account").then((result) => { if (alive) setAccount(result); }).catch((cause) => { if (alive) setProblem(cause instanceof Error ? cause.message : "Account data could not be loaded."); });
    return () => { alive = false; };
  }, [userId]);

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

  async function changePassword(event: FormEvent) {
    event.preventDefault(); setBusy(true); setProblem(""); setMessage("");
    try {
      await api("/api/auth/password", { method: "POST", body: jsonBody({ oldPassword, newPassword }) });
      setOldPassword(""); setNewPassword(""); setMessage("Password changed. Other signed-in sessions were closed.");
    } catch (cause) { setProblem(cause instanceof Error ? cause.message : "Password could not be changed."); }
    finally { setBusy(false); }
  }

  if (!user) return <AuthPage />;
  return (
    <section className="account-page">
      <div className="section-heading"><div className="eyebrow">ACCOUNT & PRIVACY</div><h1>Account settings</h1><p>Manage sign-in, privacy, and feedback.</p></div>
      <div className="account-actions-row"><span>Signed in as <strong>{user.email}</strong></span><button className="secondary-button" onClick={() => void logout()}><LogOut size={15} /> Sign out</button></div>
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}{message && <InlineNotice tone="success">{message}</InlineNotice>}
      <div className="settings-grid account-settings-grid">
        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><ShieldCheck size={20} /></div><h3>Access</h3><p>All practice, exam, lesson, and game features are open. No plan or redeem code is needed.</p>
        </div>
        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><ShieldCheck size={20} /></div><h3>Public leaderboard</h3><p>Your display name and typing summary are shown only after you opt in. Email and exact session history stay private.</p>
          <label className="account-toggle"><input type="checkbox" checked={user.leaderboardPublic} disabled={busy} onChange={(event) => void setVisibility(event.target.checked)} /><span>Show my profile on leaderboards</span></label>
        </div>
        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><LockKeyhole size={20} /></div><h3>Change password</h3><form className="account-form compact-form" onSubmit={changePassword}><PasswordField label="Current password" autoComplete="current-password" value={oldPassword} onChange={setOldPassword} /><PasswordField label="New password" autoComplete="new-password" minLength={10} value={newPassword} onChange={setNewPassword} strength /><button className="secondary-button" disabled={busy}>Update password</button></form>
        </div>
        <div className="panel setting-panel account-setting-card">
          <div className="settings-icon"><CircleAlert size={20} /></div><h3>Send feedback</h3><form className="account-form compact-form" onSubmit={sendFeedback}><label>Category<select value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value)}><option>Suggestion</option><option>Bug report</option><option>Exam content correction</option><option>Account or payment</option><option>Other</option></select></label><label>Message<textarea rows={4} minLength={10} maxLength={4000} value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} required /></label><button className="secondary-button" disabled={busy}>Send to admin</button></form></div>
      </div>
      <div className="panel account-card account-feedback-history"><div className="eyebrow">YOUR FEEDBACK</div><h3>Recent messages</h3>{account?.feedback.length ? account.feedback.map((item) => <div className="feedback-row" key={item.id}><div><strong>{item.category}</strong><small>{new Date(item.created_at).toLocaleString()}</small><p>{item.message}</p></div><span className="status-tag">{item.status}</span></div>) : <p>You have not sent feedback yet.</p>}</div>
    </section>
  );
}

export function InlineNotice({ tone, children }: { tone: "success" | "warning" | "error"; children: React.ReactNode }) {
  return <div className={`account-notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{tone === "success" ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}<span>{children}</span></div>;
}
