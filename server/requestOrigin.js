export function requestOriginAllowed(req, options = {}) {
  const origin = req.get("origin");
  if (!origin) return true;

  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  if (originUrl.username || originUrl.password || originUrl.pathname !== "/" || originUrl.search || originUrl.hash) return false;

  const requestOrigin = `${req.protocol}://${req.get("host")}`;
  if (originUrl.origin === requestOrigin) return true;

  const forwardedProto = String(req.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  const forwardedHost = String(req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
  if ((forwardedProto === "https" || forwardedProto === "http") && forwardedHost) {
    if (originUrl.origin === `${forwardedProto}://${forwardedHost}`) return true;
  }

  const isProduction = options.isProduction ?? process.env.NODE_ENV === "production";
  if (
    !isProduction &&
    originUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1", "::1", "[::1]"].includes(originUrl.hostname)
  ) return true;

  const configuredOrigin = options.appOrigin ?? process.env.APP_ORIGIN;
  if (!configuredOrigin) return false;
  try {
    return originUrl.origin === new URL(configuredOrigin).origin;
  } catch {
    return false;
  }
}
