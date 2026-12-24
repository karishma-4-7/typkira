export function isSubscriptionsEnabled(environment = process.env) {
  return environment.SUBSCRIPTIONS_ENABLED?.trim().toLowerCase() === "true";
}
