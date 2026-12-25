import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Keyboard,
  Play,
  RotateCcw,
} from "lucide-react";

import "./TypingLessonLibrary.css";
import TypingKeyboardGuide from "./TypingKeyboardGuide";
import TypingLessonRunner from "./TypingLessonRunner";
import { useAuth } from "../../account/useAuth";
import { enqueueAccountSyncOperation } from "../../../app/offlineSyncQueue";
import {
  getLessonProgress,
  saveLessonProgress,
} from "../history/typingLessonProgress";

type LessonCategory = "basics" | "english" | "hindi" | "speed" | "exam";

interface TypingLesson {
  id: string;
  title: string;
  description: string;
  category: LessonCategory;
  level: "Beginner" | "Intermediate" | "Advanced";
  duration: string;
  language: "english" | "mangal";
  steps: string[];
}

const LESSONS: TypingLesson[] = [
  {
    id: "posture",
    title: "Posture & Hand Placement",
    description: "Place your fingers on the home row and stay relaxed.",
    category: "basics",
    level: "Beginner",
    duration: "5 min",
    language: "english",
    steps: [
      "Rest left fingers on A, S, D, F and right fingers on J, K, L, ;.",
      "Keep both thumbs hovering lightly over the Spacebar.",
      "Feel the raised bumps on F and J without looking down.",
    ],
  },
  {
    id: "english-home-row",
    title: "English Home Row",
    description: "Master A S D F and J K L ; keys with guided hands.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    language: "english",
    steps: [
      "Keep fingers anchored to A, S, D, F and J, K, L, ;.",
      "Tap each highlighted key gently with its matching finger.",
      "Focus on 95%+ accuracy before speeding up.",
    ],
  },
  {
    id: "english-top-row",
    title: "English Top Row",
    description: "Reach Q–T and Y–P cleanly and return to home row.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    language: "english",
    steps: [
      "Reach up to Q, W, E, R, T with your left hand.",
      "Reach up to Y, U, I, O, P with your right hand.",
      "Return every finger back to the home row immediately.",
    ],
  },
  {
    id: "english-bottom-row",
    title: "English Bottom Row",
    description: "Build accuracy on Z, X, C, V, B, N, M and punctuation.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    language: "english",
    steps: [
      "Curl downward gently without twisting your wrists.",
      "Use the opposite hand's Shift when needed.",
    ],
  },
  {
    id: "english-words",
    title: "Common English Words",
    description: "Build smooth flow across everyday words.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    language: "english",
    steps: [
      "Keep your eyes on the prompt line instead of the keys.",
      "Hit Space cleanly with either thumb after each word.",
    ],
  },
  {
    id: "english-sentences",
    title: "English Sentences",
    description: "Combine capitals, spaces, and punctuation smoothly.",
    category: "english",
    level: "Intermediate",
    duration: "15 min",
    language: "english",
    steps: [
      "Hold the opposite Shift key for capital letters.",
      "Keep a steady rhythm across full sentences.",
    ],
  },
  {
    id: "speed-accuracy",
    title: "Speed & Rhythm",
    description: "Balance consistent pace with clean accuracy.",
    category: "speed",
    level: "Intermediate",
    duration: "15 min",
    language: "english",
    steps: [
      "Avoid rushing past tricky words.",
      "Maintain a calm, even cadence between keystrokes.",
    ],
  },
  {
    id: "english-paragraph",
    title: "English Paragraphs",
    description: "Build stamina on longer passages.",
    category: "english",
    level: "Intermediate",
    duration: "15 min",
    language: "english",
    steps: [
      "Look a word ahead while typing the current word.",
      "Review errors after finishing to spot weak keys.",
    ],
  },
  {
    id: "hindi-keyboard",
    title: "Hindi Home Row Basics",
    description: "Learn Devanagari placement with Mangal / InScript.",
    category: "hindi",
    level: "Beginner",
    duration: "10 min",
    language: "mangal",
    steps: [
      "Switch your system keyboard to Hindi (InScript / Mangal).",
      "Check the key map below each character before pressing.",
    ],
  },
  {
    id: "hindi-words",
    title: "Hindi Word Practice",
    description: "Type familiar Hindi words and matras cleanly.",
    category: "hindi",
    level: "Beginner",
    duration: "10 min",
    language: "mangal",
    steps: [
      "Type consonant first, then matra in Mangal InScript.",
      "Accuracy first — matras count heavily in exams.",
    ],
  },
  {
    id: "hindi-sentences",
    title: "Hindi Sentences",
    description: "Full Hindi sentences with conjuncts and punctuation.",
    category: "hindi",
    level: "Intermediate",
    duration: "15 min",
    language: "mangal",
    steps: [
      "Use Shift + . for Purna Viram (।) in InScript.",
      "Keep steady rhythm on halant combinations.",
    ],
  },
  {
    id: "exam-readiness",
    title: "Exam Readiness Drill",
    description: "Simulated timed passage to build test confidence.",
    category: "exam",
    level: "Advanced",
    duration: "20 min",
    language: "english",
    steps: [
      "Treat every word as final without overusing Backspace.",
      "Keep shoulders relaxed for consistent accuracy.",
    ],
  },
];

const CATEGORIES: { id: "all" | LessonCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "basics", label: "Basics" },
  { id: "english", label: "English" },
  { id: "hindi", label: "Hindi" },
  { id: "speed", label: "Speed" },
  { id: "exam", label: "Exam Prep" },
];

function readCompletedLessons(ownerId?: string): string[] {
  try {
    return getLessonProgress(ownerId).completedLessonIds;
  } catch {
    return [];
  }
}

export function TypingLessonLibrary() {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState<"all" | LessonCategory>("all");
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [showKeyMap, setShowKeyMap] = useState(false);
  const [completedLessons, setCompletedLessons] = useState<string[]>(() => readCompletedLessons(user?.id));

  useEffect(() => {
    const refresh = () => setCompletedLessons(readCompletedLessons(user?.id));
    refresh();
    window.addEventListener("typeforge-lessons-updated", refresh);
    return () => window.removeEventListener("typeforge-lessons-updated", refresh);
  }, [user?.id]);

  const filteredLessons = useMemo(() => {
    if (activeCategory === "all") return LESSONS;
    return LESSONS.filter((lesson) => lesson.category === activeCategory);
  }, [activeCategory]);

  const activeLesson = LESSONS.find((lesson) => lesson.id === activeLessonId);
  const completionPct = Math.round((completedLessons.length / LESSONS.length) * 100);

  function markLessonCompleted(lessonId: string) {
    if (completedLessons.includes(lessonId)) return;
    const updated = [...completedLessons, lessonId];
    setCompletedLessons(updated);
    saveLessonProgress(updated, user?.id);
    window.dispatchEvent(new Event("typeforge-lessons-updated"));
    if (user?.id) {
      void enqueueAccountSyncOperation(
        user.id,
        "lesson-completion",
        { lessonId, completedAt: new Date().toISOString() },
        crypto.randomUUID(),
      );
    }
  }

  function resetLessonProgress() {
    setCompletedLessons([]);
    saveLessonProgress([], user?.id);
    window.dispatchEvent(new Event("typeforge-lessons-updated"));
  }

  // Focused TypingClub-style player view (no nested boxes!)
  if (activeLesson) {
    return (
      <section className="ll-page">
        <TypingLessonRunner
          key={activeLesson.id}
          lessonId={activeLesson.id}
          title={activeLesson.title}
          language={activeLesson.language}
          steps={activeLesson.steps}
          completed={completedLessons.includes(activeLesson.id)}
          onExit={() => setActiveLessonId(null)}
          onComplete={() => markLessonCompleted(activeLesson.id)}
          onMarkComplete={() => markLessonCompleted(activeLesson.id)}
        />
      </section>
    );
  }

  return (
    <section className="ll-page">
      <header className="ll-header">
        <div>
          <h1>Learning Centre</h1>
          <p className="ll-sub">
            {completedLessons.length} of {LESSONS.length} lessons completed · {completionPct}%
          </p>
        </div>

        <div className="ll-header-actions">
          <button
            type="button"
            className={`ll-keymap-toggle ${showKeyMap ? "is-active" : ""}`}
            aria-expanded={showKeyMap}
            onClick={() => setShowKeyMap((v) => !v)}
          >
            <Keyboard size={16} />
            <span>{showKeyMap ? "Hide key guide" : "Keyboard & Hindi guide"}</span>
          </button>
          {completedLessons.length > 0 && (
            <button type="button" className="ll-reset-btn" onClick={resetLessonProgress}>
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </header>

      <div className="ll-progress-bar" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completionPct}>
        <div style={{ width: `${completionPct}%` }} />
      </div>

      {showKeyMap && (
        <section className="ll-guide-section">
          <TypingKeyboardGuide />
        </section>
      )}

      <nav className="ll-tabs" aria-label="Filter lessons">
        {CATEGORIES.map((category) => (
          <button
            type="button"
            key={category.id}
            className={activeCategory === category.id ? "is-active" : ""}
            aria-pressed={activeCategory === category.id}
            onClick={() => setActiveCategory(category.id)}
          >
            {category.label}
          </button>
        ))}
      </nav>

      <div className="ll-grid">
        {filteredLessons.map((lesson, index) => {
          const completed = completedLessons.includes(lesson.id);
          return (
            <article
              key={lesson.id}
              className={`ll-card ${completed ? "is-done" : ""}`}
            >
              <div className="ll-card-meta">
                <span>{String(index + 1).padStart(2, "0")} · {lesson.level} · {lesson.duration}</span>
                {completed && <CheckCircle2 size={17} className="ll-done-icon" aria-label="Completed" />}
              </div>

              <h3>{lesson.title}</h3>
              <p>{lesson.description}</p>

              <button
                type="button"
                className="ll-start-btn"
                onClick={() => setActiveLessonId(lesson.id)}
              >
                <Play size={14} />
                <span>{completed ? "Practice again" : "Start lesson"}</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default TypingLessonLibrary;
