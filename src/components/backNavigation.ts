import type { NavigateFunction } from "react-router-dom";

/**
 * Steps back to the previous in-app page when browser history is available,
 * falling back to a safe route when the user opened this URL directly.
 */
export function navigateBackOrFallback(navigate: NavigateFunction, fallbackTo = "/exams") {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  if (typeof idx === "number" && idx > 0) {
    navigate(-1);
    return;
  }
  if (window.history.length > 1 && document.referrer && document.referrer.startsWith(window.location.origin)) {
    navigate(-1);
    return;
  }
  navigate(fallbackTo);
}
