import { readDailyGoalSnapshot } from "../features/typing/dailyGoal";

const REMINDER_ENABLED_KEY = "typkira-reminder-enabled-v1";
const REMINDER_TIME_KEY = "typkira-reminder-time-v1";
const LAST_GOAL_NOTIFY_KEY = "typkira-last-goal-notify-v1";
const LAST_STREAK_NOTIFY_KEY = "typkira-last-streak-notify-v1";

function todayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  return Notification.requestPermission();
}

export function getLocalReminderSettings(): { enabled: boolean; time: string } {
  try {
    return {
      enabled: localStorage.getItem(REMINDER_ENABLED_KEY) === "1",
      time: localStorage.getItem(REMINDER_TIME_KEY) || "20:00",
    };
  } catch {
    return { enabled: false, time: "20:00" };
  }
}

export function saveLocalReminderSettings(enabled: boolean, time: string): void {
  try {
    localStorage.setItem(REMINDER_ENABLED_KEY, enabled ? "1" : "0");
    localStorage.setItem(REMINDER_TIME_KEY, /^\d{2}:\d{2}$/.test(time) ? time : "20:00");
  } catch {
    // ignore storage errors
  }
}

export async function showAppNotification(title: string, body: string, tag = "typkira-reminder"): Promise<boolean> {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === "function") {
        await registration.showNotification(title, {
          body,
          tag,
          icon: "/typkira-logo.svg",
          badge: "/typkira-logo.svg",
        });
        return true;
      }
    }
  } catch {
    // fallback to window Notification
  }
  try {
    new Notification(title, { body, tag, icon: "/typkira-logo.svg" });
    return true;
  } catch {
    return false;
  }
}

export async function checkAndSendDailyReminders(streakCount: number): Promise<void> {
  const settings = getLocalReminderSettings();
  if (!settings.enabled || getNotificationPermission() !== "granted") return;

  const now = new Date();
  const [targetHour, targetMinute] = settings.time.split(":").map(Number);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = (Number.isFinite(targetHour) ? targetHour : 20) * 60 + (Number.isFinite(targetMinute) ? targetMinute : 0);
  if (currentMinutes < targetMinutes) return;

  const today = todayDateKey();
  const snapshot = readDailyGoalSnapshot();
  const goalSeconds = snapshot.goalMinutes * 60;
  const remainingMinutes = Math.max(1, Math.ceil((goalSeconds - snapshot.practiceSeconds) / 60));

  if (snapshot.practiceSeconds < goalSeconds) {
    let lastGoal = "";
    try { lastGoal = localStorage.getItem(LAST_GOAL_NOTIFY_KEY) || ""; } catch { /* noop */ }
    if (lastGoal !== today) {
      const sent = await showAppNotification(
        "Daily Goal Reminder",
        `You have ${remainingMinutes} min left to reach today's ${snapshot.goalMinutes}-minute typing goal.`,
        "typkira-daily-goal",
      );
      if (sent) {
        try { localStorage.setItem(LAST_GOAL_NOTIFY_KEY, today); } catch { /* noop */ }
      }
    }
  }

  if (streakCount > 0 && snapshot.practiceSeconds < 60 && now.getHours() >= Math.min(22, targetHour + 1)) {
    let lastStreak = "";
    try { lastStreak = localStorage.getItem(LAST_STREAK_NOTIFY_KEY) || ""; } catch { /* noop */ }
    if (lastStreak !== today) {
      const sent = await showAppNotification(
        "Protect Your Typing Streak",
        `Don't lose your ${streakCount}-day streak! Complete a quick 1-minute session before midnight.`,
        "typkira-streak-risk",
      );
      if (sent) {
        try { localStorage.setItem(LAST_STREAK_NOTIFY_KEY, today); } catch { /* noop */ }
      }
    }
  }
}
