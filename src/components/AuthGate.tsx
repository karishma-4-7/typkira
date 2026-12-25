import { LockKeyhole, LogIn, UserPlus } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import "./AuthGate.css";

interface AuthGateProps {
  title: string;
  description: string;
  backTo?: string;
  backLabel?: string;
}

/**
 * Blocks protected interactive experiences (Games, Exam Tests) until the user signs in,
 * and preserves the current destination via `?returnTo=` so they resume immediately after login.
 */
export function AuthGate({ title, description, backTo = "/", backLabel = "Back to dashboard" }: AuthGateProps) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const loginHref = `/account?returnTo=${encodeURIComponent(returnTo)}`;
  const registerHref = `/account?mode=register&returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <section className="auth-gate" role="region" aria-label={title}>
      <div className="auth-gate__card">
        <div className="auth-gate__icon" aria-hidden="true">
          <LockKeyhole size={26} />
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="auth-gate__actions">
          <Link to={loginHref} className="primary-button">
            <LogIn size={16} />
            Sign in to continue
          </Link>
          <Link to={registerHref} className="secondary-button">
            <UserPlus size={16} />
            Create free account
          </Link>
        </div>
        <Link to={backTo} className="auth-gate__back">
          {backLabel}
        </Link>
      </div>
    </section>
  );
}
