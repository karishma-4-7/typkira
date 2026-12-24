
import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  BookOpen,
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

type LessonCategory =
  | "basics"
  | "english"
  | "hindi"
  | "speed"
  | "exam";

interface TypingLesson {
  id: string;
  title: string;
  description: string;
  category: LessonCategory;
  level: "Beginner" | "Intermediate" | "Advanced";
  duration: string;
  steps: string[];
}

const LESSONS: TypingLesson[] = [
  {
    id: "posture",
    title: "Correct Typing Posture",
    description:
      "Learn comfortable sitting posture and proper hand placement.",
    category: "basics",
    level: "Beginner",
    duration: "5 min",
    steps: [
      "Sit comfortably with your back supported.",
      "Keep your wrists relaxed and shoulders comfortable.",
      "Place your fingers on the home row.",
      "Type gently without unnecessary force.",
    ],
  },
  {
    id: "english-home-row",
    title: "English Home Row",
    description: "Learn the foundation keys for touch typing.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Place your left fingers on A, S, D and F.",
      "Place your right fingers on J, K, L and semicolon.",
      "Keep your thumbs near the spacebar.",
      "Practise returning your fingers to the home row.",
    ],
  },
  {
    id: "english-top-row",
    title: "English Top Row",
    description:
      "Practise reaching the upper row while maintaining finger position.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Practise Q, W, E, R and T with your left hand.",
      "Practise Y, U, I, O and P with your right hand.",
      "Return your fingers to the home row after reaching.",
    ],
  },
  {
    id: "english-bottom-row",
    title: "English Bottom Row",
    description: "Build control over the lower row of the keyboard.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Practise Z, X, C, V and B.",
      "Practise N, M, comma and period.",
      "Focus on correct fingers before increasing speed.",
    ],
  },
  {
    id: "english-words",
    title: "English Word Practice",
    description: "Build accuracy with common English words.",
    category: "english",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Start with short, familiar words.",
      "Look at the text instead of your keyboard.",
      "Correct mistakes by slowing down when necessary.",
    ],
  },
  {
    id: "english-sentences",
    title: "English Sentences",
    description: "Practise spaces, punctuation and sentence flow.",
    category: "english",
    level: "Intermediate",
    duration: "15 min",
    steps: [
      "Read the whole sentence before typing.",
      "Use the spacebar consistently.",
      "Practise commas, full stops and capital letters.",
    ],
  },
  {
    id: "speed-accuracy",
    title: "Speed and Accuracy",
    description:
      "Develop a reliable balance between typing speed and accuracy.",
    category: "speed",
    level: "Intermediate",
    duration: "15 min",
    steps: [
      "Start at a comfortable pace.",
      "Avoid rushing when you encounter difficult words.",
      "Review your WPM, accuracy and errors after the exercise.",
    ],
  },
  {
    id: "english-paragraph",
    title: "English Paragraph Practice",
    description:
      "Improve consistency during longer typing sessions.",
    category: "english",
    level: "Intermediate",
    duration: "15 min",
    steps: [
      "Maintain a steady rhythm.",
      "Pay attention to punctuation and capitalisation.",
      "Review errors after finishing the paragraph.",
    ],
  },
  {
    id: "hindi-keyboard",
    title: "Hindi Keyboard Introduction",
    description:
      "Understand Hindi typing and keyboard layouts.",
    category: "hindi",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Identify the Hindi keyboard layout required for your goal.",
      "Understand how the selected layout produces Hindi characters.",
      "Practise with the same layout used in your target exam.",
    ],
  },
  {
    id: "hindi-words",
    title: "Hindi Word Practice",
    description:
      "Practise Hindi words using your selected layout.",
    category: "hindi",
    level: "Beginner",
    duration: "10 min",
    steps: [
      "Begin with familiar Hindi words.",
      "Pay attention to matras and combined characters.",
      "Focus on accurate characters before increasing speed.",
    ],
  },
  {
    id: "hindi-sentences",
    title: "Hindi Sentence Practice",
    description:
      "Improve consistency when typing complete Hindi sentences.",
    category: "hindi",
    level: "Intermediate",
    duration: "15 min",
    steps: [
      "Practise complete sentences using your selected layout.",
      "Pay attention to matras, spaces and punctuation.",
      "Review mistakes before repeating the exercise.",
    ],
  },
  {
    id: "exam-readiness",
    title: "Typing Exam Readiness",
    description:
      "Prepare for timed typing tests and evaluate your performance.",
    category: "exam",
    level: "Advanced",
    duration: "20 min",
    steps: [
      "Read the exam instructions carefully.",
      "Practise under a fixed time limit.",
      "Review speed, accuracy and errors after the test.",
      "Repeat the exercise to track improvement.",
    ],
  },
];

const CATEGORIES: {
  id: "all" | LessonCategory;
  label: string;
}[] = [
  { id: "all", label: "All Lessons" },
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

function persistCompletedLessons(ids: string[], ownerId?: string): void {
  saveLessonProgress(ids, ownerId);
}

export function TypingLessonLibrary() {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState<
    "all" | LessonCategory
  >("all");

  const [activeLessonId, setActiveLessonId] =
    useState<string | null>(null);

  const [showKeyboardGuide, setShowKeyboardGuide] =
    useState(false);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(true);

  const [completedLessons, setCompletedLessons] = useState<string[]>(() => readCompletedLessons(user?.id));

  useEffect(() => {
    const refresh = () => setCompletedLessons(readCompletedLessons(user?.id));
    refresh();
    window.addEventListener("typeforge-lessons-updated", refresh);
    return () => window.removeEventListener("typeforge-lessons-updated", refresh);
  }, [user?.id]);

  const filteredLessons = useMemo(() => {
    if (activeCategory === "all") {
      return LESSONS;
    }

    return LESSONS.filter(
      (lesson) => lesson.category === activeCategory,
    );
  }, [activeCategory]);

  const activeLesson = LESSONS.find(
    (lesson) => lesson.id === activeLessonId,
  );

  const completionPercentage = Math.round(
    (completedLessons.length / LESSONS.length) * 100,
  );

  function markLessonCompleted(lessonId: string) {
    if (completedLessons.includes(lessonId)) return;
    const updated = [...completedLessons, lessonId];
    setCompletedLessons(updated);
    persistCompletedLessons(updated, user?.id);
    window.dispatchEvent(new Event("typeforge-lessons-updated"));
    if (user?.id) {
      void enqueueAccountSyncOperation(user.id, "lesson-completion", { lessonId, completedAt: new Date().toISOString() }, crypto.randomUUID());
    }
  }

  function resetLessonProgress() {
    setCompletedLessons([]);
    persistCompletedLessons([], user?.id);
    window.dispatchEvent(new Event("typeforge-lessons-updated"));
  }

  function openLesson(lessonId: string) {
    setActiveLessonId(lessonId);
    setShowKeyboardGuide(false);
  }

  function returnToLibrary() {
    setActiveLessonId(null);
    setShowKeyboardGuide(false);
  }

  return (
    <section className="lesson-library">
      <header className="lesson-library__header">
        <div>
          <p className="lesson-library__eyebrow">
            LEARN AT YOUR OWN PACE
          </p>

          <h2>Typing Lesson Library</h2>

          <p>
            Learn the fundamentals, practise English and Hindi,
            and build confidence for typing exams.
          </p>
        </div>

        <div className="lesson-library__progress">
          <strong>
            {completedLessons.length}/{LESSONS.length}
          </strong>

          <span>Lessons completed</span>

          <div
            className="lesson-library__progress-track"
            role="progressbar"
            aria-label="Lesson completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completionPercentage}
          >
            <div
              className="lesson-library__progress-fill"
              style={{
                width: `${completionPercentage}%`,
              }}
            />
          </div>

          <small>{completionPercentage}% complete</small>
        </div>
      </header>

      {!activeLesson && (
        <section className="lesson-library__starter" aria-labelledby="lesson-starter-title">
          <div className="lesson-library__starter-heading">
            <div>
              <span className="lesson-library__eyebrow">START HERE</span>
              <h3 id="lesson-starter-title">New to typing? Learn where every finger goes.</h3>
              <p>Begin with the home row. The highlighted key shows the next letter and the finger to use.</p>
            </div>
            <button
              type="button"
              aria-expanded={showBeginnerGuide}
              onClick={() => setShowBeginnerGuide((visible) => !visible)}
            >
              {showBeginnerGuide ? "Hide guide" : "Show finger guide"}
            </button>
          </div>
          {showBeginnerGuide && <TypingKeyboardGuide />}
        </section>
      )}

      {activeLesson ? (
        <div className="lesson-library__active">
          <button
            type="button"
            className="lesson-library__back"
            onClick={returnToLibrary}
          >
            <ChevronLeft size={18} />
            Back to all lessons
          </button>

          <article className="lesson-detail">
            <div className="lesson-detail__top">
              <div>
                <span className="lesson-detail__level">
                  {activeLesson.level}
                </span>

                <h3>{activeLesson.title}</h3>

                <p>{activeLesson.description}</p>
              </div>

              <span className="lesson-detail__duration">
                {activeLesson.duration}
              </span>
            </div>

            <h4>What you will practise</h4>

            <ol className="lesson-detail__steps">
              {activeLesson.steps.map((step, index) => (
                <li key={`${activeLesson.id}-step-${index}`}>
                  {step}
                </li>
              ))}
            </ol>

            {activeLesson.category === "basics" && (
              <div className="lesson-detail__guide">
                <button
                  type="button"
                  aria-expanded={showKeyboardGuide}
                  onClick={() =>
                    setShowKeyboardGuide((visible) => !visible)
                  }
                >
                  <BookOpen size={18} />

                  {showKeyboardGuide
                    ? "Hide keyboard guide"
                    : "Open keyboard guide"}
                </button>

                {showKeyboardGuide && <TypingKeyboardGuide />}
              </div>
            )}

            {completedLessons.includes(activeLesson.id) && (
              <p className="lesson-detail__completed">
                <CheckCircle2 size={18} />
                This lesson is completed.
              </p>
            )}
          </article>

          <div className="lesson-library__exercise">
            <h3>Practice exercise</h3>

            <p>
              Type the displayed text and review your performance
              when the exercise finishes.
            </p>

            <TypingLessonRunner
              key={activeLesson.id}
              lessonId={activeLesson.id}
              title={activeLesson.title}
              onExit={returnToLibrary}
              onComplete={() =>
                markLessonCompleted(activeLesson.id)
              }
            />
          </div>

          {!completedLessons.includes(activeLesson.id) && (
            <button
              type="button"
              className="lesson-library__complete"
              onClick={() =>
                markLessonCompleted(activeLesson.id)
              }
            >
              <CheckCircle2 size={18} />
              Mark lesson as completed
            </button>
          )}
        </div>
      ) : (
        <>
          <nav
            className="lesson-library__filters"
            aria-label="Filter lessons by category"
          >
            {CATEGORIES.map((category) => (
              <button
                type="button"
                key={category.id}
                className={
                  activeCategory === category.id
                    ? "is-active"
                    : ""
                }
                aria-pressed={activeCategory === category.id}
                onClick={() =>
                  setActiveCategory(category.id)
                }
              >
                {category.label}
              </button>
            ))}
          </nav>

          <div className="lesson-library__grid">
            {filteredLessons.map((lesson, index) => {
              const completed = completedLessons.includes(
                lesson.id,
              );

              return (
                <article
                  className={`lesson-card ${
                    completed ? "is-completed" : ""
                  }`}
                  key={lesson.id}
                >
                  <div className="lesson-card__top">
                    <span className="lesson-card__number">
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    {completed && (
                      <span
                        className="lesson-card__check"
                        aria-label="Completed"
                      >
                        <CheckCircle2 size={20} />
                      </span>
                    )}
                  </div>

                  <span className="lesson-card__level">
                    {lesson.level}
                  </span>

                  <h3>{lesson.title}</h3>

                  <p>{lesson.description}</p>

                  <div className="lesson-card__footer">
                    <span>{lesson.duration}</span>

                    <button
                      type="button"
                      onClick={() => openLesson(lesson.id)}
                    >
                      <Play size={16} />

                      {completed
                        ? "Practise again"
                        : "Start lesson"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredLessons.length === 0 && (
            <p className="lesson-library__empty">
              No lessons found in this category.
            </p>
          )}

          <div className="lesson-library__bottom">
            <p>
              Completed {completedLessons.length} of{" "}
              {LESSONS.length} lessons. Keep practising to
              improve your consistency.
            </p>

            <button
              type="button"
              className="lesson-library__reset"
              onClick={resetLessonProgress}
              disabled={completedLessons.length === 0}
            >
              <RotateCcw size={16} />
              Reset lesson progress
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export default TypingLessonLibrary;
