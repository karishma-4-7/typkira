import { splitCharacters } from "./engine/typingEngine";

export type PracticeFocus = "balanced" | "accuracy" | "speed";

export interface PracticeRules {
  allowBackspace: boolean;
  allowDelete: boolean;
  highlightErrors: boolean;
  focus: PracticeFocus;
}

export function shouldBlockDeletionKey(
  key: string,
  rules: Pick<PracticeRules, "allowBackspace" | "allowDelete">,
) {
  return (key === "Backspace" && !rules.allowBackspace)
    || (key === "Delete" && !rules.allowDelete);
}

export function shouldBlockDeletionInputType(
  inputType: string,
  rules: Pick<PracticeRules, "allowBackspace" | "allowDelete">,
) {
  if (!inputType.startsWith("delete")) return false;
  if (/Backward$/u.test(inputType)) return !rules.allowBackspace;
  if (/Forward$/u.test(inputType)) return !rules.allowDelete;
  return !rules.allowBackspace && !rules.allowDelete;
}

export function isPracticeInputAllowed(
  value: string,
  passage: string,
  focus: PracticeFocus,
) {
  if (focus !== "accuracy") return true;
  const typedCharacters = splitCharacters(value);
  const expectedCharacters = splitCharacters(passage);
  return typedCharacters.every((character, index) => character === expectedCharacters[index]);
}
