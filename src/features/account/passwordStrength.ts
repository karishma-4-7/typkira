export interface PasswordStrength {
  score: number;
  label: "Weak" | "Fair" | "Good" | "Strong";
  hint: string;
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (password.length < 10) return { score: 0, label: "Weak", hint: "Use at least 10 characters." };
  const checks = [
    password.length >= 14,
    /[a-z]/u.test(password) && /[A-Z]/u.test(password),
    /\d/u.test(password),
    /[^\p{L}\p{N}]/u.test(password),
  ];
  const score = checks.filter(Boolean).length;
  if (score >= 4) return { score, label: "Strong", hint: "Long and varied; keep it unique to this account." };
  if (score >= 3) return { score, label: "Good", hint: "A longer password or another character type can make it stronger." };
  if (score >= 2) return { score, label: "Fair", hint: "Try adding length and a mix of character types." };
  return { score, label: "Weak", hint: "Add length and vary the characters you use." };
}
