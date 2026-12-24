import { useEffect, useRef, useState } from "react";
import {
  DAILY_GOAL_EVENT,
  DAILY_DATE_KEY,
  DAILY_GOAL_KEY,
  DAILY_SECONDS_KEY,
  publishDailyGoalSnapshot,
  readDailyGoalSnapshot,
  type DailyGoalSnapshot,
} from "../dailyGoal";

interface TypingDailyGoalProps {
  elapsedSeconds: number;
}

function todayKey(): string {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export default function TypingDailyGoal({ elapsedSeconds }: TypingDailyGoalProps) {
  const [snapshot, setSnapshot] = useState(readDailyGoalSnapshot);
  const previousElapsedRef = useRef(elapsedSeconds);

  useEffect(() => {
    const updateGoal = (event: Event) => {
      const detail = (event as CustomEvent<DailyGoalSnapshot>).detail;
      if (detail && Number.isFinite(detail.goalMinutes)) {
        setSnapshot((current) => current.goalMinutes === detail.goalMinutes
          ? current
          : { ...current, goalMinutes: detail.goalMinutes });
      }
    };
    window.addEventListener(DAILY_GOAL_EVENT, updateGoal);
    return () => window.removeEventListener(DAILY_GOAL_EVENT, updateGoal);
  }, []);

  useEffect(() => {
    const previous = previousElapsedRef.current;
    previousElapsedRef.current = elapsedSeconds;
    if (elapsedSeconds < previous) return;
    const difference = elapsedSeconds - previous;
    if (difference > 0) setSnapshot((current) => ({ ...current, practiceSeconds: current.practiceSeconds + difference }));
  }, [elapsedSeconds]);

  useEffect(() => {
    try {
      localStorage.setItem(DAILY_GOAL_KEY, String(snapshot.goalMinutes));
      localStorage.setItem(DAILY_SECONDS_KEY, String(snapshot.practiceSeconds));
      localStorage.setItem(DAILY_DATE_KEY, todayKey());
    } catch {
      // Keep the progress in memory if storage is unavailable.
    }
    publishDailyGoalSnapshot(snapshot);
  }, [snapshot]);

  return null;
}
