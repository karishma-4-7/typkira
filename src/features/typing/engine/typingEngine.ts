
export interface TypingAnalysis {
  totalTypedCharacters: number;
  correctCharacters: number;
  incorrectCharacters: number;
  accuracy: number;
  progress: number;
  remainingCharacters: number;
  extraCharacters: number;
  correctPositions: number;
}

export interface TypingMetrics extends TypingAnalysis {
  elapsedSeconds: number;
  grossWpm: number;
  netWpm: number;
}

interface Segment {
  segment: string;
}

interface SegmenterLike {
  segment(input: string): Iterable<Segment>;
}

interface IntlWithSegmenter {
  Segmenter?: new (
    locale?: string,
    options?: { granularity: "grapheme" }
  ) => SegmenterLike;
}

/**
 * Split text into user-perceived characters when the browser supports
 * Intl.Segmenter. Fall back to Unicode code points otherwise.
 *
 * This is useful for Hindi combining marks and many Unicode characters.
 * It does not replace a dedicated Hindi keyboard/layout engine.
 */
export function splitCharacters(text: string): string[] {
  const normalizedText = text.normalize("NFC");
  const intlObject = Intl as unknown as IntlWithSegmenter;

  if (typeof intlObject.Segmenter === "function") {
    const segmenter = new intlObject.Segmenter("hi", {
      granularity: "grapheme",
    });

    return Array.from(
      segmenter.segment(normalizedText),
      (item) => item.segment
    );
  }

  return Array.from(normalizedText);
}

/**
 * Count correctly typed characters at their expected positions.
 */
export function countCorrectCharacters(
  original: string,
  typed: string
): number {
  const expected = splitCharacters(original);
  const actual = splitCharacters(typed);

  let correct = 0;

  for (let i = 0; i < actual.length; i++) {
    if (i < expected.length && actual[i] === expected[i]) {
      correct++;
    }
  }

  return correct;
}

/**
 * Count incorrect characters, including extra characters.
 */
export function countIncorrectCharacters(
  original: string,
  typed: string
): number {
  return (
    splitCharacters(typed).length -
    countCorrectCharacters(original, typed)
  );
}

/**
 * Accuracy is based on typed characters.
 * An empty session starts at 100% until typing begins.
 */
export function calculateAccuracy(
  original: string,
  typed: string
): number {
  const actual = splitCharacters(typed);

  if (actual.length === 0) return 100;

  const correct = countCorrectCharacters(original, typed);

  return Math.round((correct / actual.length) * 100);
}

/**
 * Gross WPM = all typed characters / 5 / elapsed minutes.
 */
export function calculateGrossWpm(
  totalTypedCharacters: number,
  elapsedSeconds: number
): number {
  if (elapsedSeconds <= 0) return 0;

  return Math.round(
    (Math.max(0, totalTypedCharacters) * 60) /
      (5 * elapsedSeconds)
  );
}

/**
 * Net WPM uses correctly typed characters as a basic learning metric.
 * Official exams may require different scoring rules.
 */
export function calculateWpm(
  correctCharacters: number,
  elapsedSeconds: number
): number {
  if (elapsedSeconds <= 0) return 0;

  return Math.round(
    (Math.max(0, correctCharacters) * 60) /
      (5 * elapsedSeconds)
  );
}

/**
 * Percentage of the original passage covered by the typed text.
 */
export function calculateProgress(
  original: string,
  typed: string
): number {
  const expected = splitCharacters(original);
  const actual = splitCharacters(typed);

  if (expected.length === 0) return 100;

  return Math.min(
    100,
    Math.round((actual.length / expected.length) * 100)
  );
}

export function countRemainingCharacters(
  original: string,
  typed: string
): number {
  return Math.max(
    0,
    splitCharacters(original).length -
      splitCharacters(typed).length
  );
}

/**
 * Detailed comparison of the current typing session.
 */
export function analyzeTyping(
  original: string,
  typed: string
): TypingAnalysis {
  const expected = splitCharacters(original);
  const actual = splitCharacters(typed);

  let correctPositions = 0;

  for (let i = 0; i < actual.length; i++) {
    if (i < expected.length && actual[i] === expected[i]) {
      correctPositions++;
    }
  }

  const extraCharacters = Math.max(
    0,
    actual.length - expected.length
  );

  return {
    totalTypedCharacters: actual.length,
    correctCharacters: correctPositions,
    incorrectCharacters: actual.length - correctPositions,
    accuracy:
      actual.length === 0
        ? 100
        : Math.round((correctPositions / actual.length) * 100),
    progress:
      expected.length === 0
        ? 100
        : Math.min(
            100,
            Math.round((actual.length / expected.length) * 100)
          ),
    remainingCharacters: Math.max(
      0,
      expected.length - actual.length
    ),
    extraCharacters,
    correctPositions,
  };
}

/**
 * Calculate all basic live metrics from one session snapshot.
 */
export function calculateTypingMetrics(
  original: string,
  typed: string,
  elapsedSeconds: number
): TypingMetrics {
  const analysis = analyzeTyping(original, typed);
  const safeElapsed = Math.max(0, elapsedSeconds);

  return {
    ...analysis,
    elapsedSeconds: safeElapsed,
    grossWpm: calculateGrossWpm(
      analysis.totalTypedCharacters,
      safeElapsed
    ),
    netWpm: calculateWpm(
      analysis.correctCharacters,
      safeElapsed
    ),
  };
}
