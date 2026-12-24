export type AuthRole = "user" | "admin" | "super_admin";

export function postAuthDestination(role: AuthRole, returnTo: string | null, origin: string): string | null {
  if (returnTo) {
    try {
      const target = new URL(returnTo, origin);
      if (target.origin === origin) return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      // Fall through to the role's default landing page.
    }
  }
  return role === "admin" || role === "super_admin" ? "/admin" : null;
}
