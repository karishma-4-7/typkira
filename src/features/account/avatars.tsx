import type { CSSProperties } from "react";
import { initialsForName, isSafeImageAvatar, PRESET_AVATARS } from "./avatarUtils";

function PresetGlyph({ symbol, color }: { symbol: string; color: string }) {
  switch (symbol) {
    case "scholar":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M18 8L5 14l13 6 13-6-13-6z" fill={color} />
          <path d="M10 17v6c0 2.5 3.6 4.5 8 4.5s8-2 8-4.5v-6" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "astro":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="9.5" stroke={color} strokeWidth="2.4" />
          <ellipse cx="18" cy="17.5" rx="6" ry="4.5" fill={color} fillOpacity="0.9" />
          <circle cx="29" cy="11" r="2" fill={color} />
        </svg>
      );
    case "fox":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M9 11l5 5h8l5-5 1 11-10 7-10-7 1-11z" fill={color} />
          <circle cx="14.5" cy="19.5" r="1.4" fill="#ea580c" />
          <circle cx="21.5" cy="19.5" r="1.4" fill="#ea580c" />
        </svg>
      );
    case "owl":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="9" y="9" width="18" height="19" rx="9" stroke={color} strokeWidth="2.4" />
          <circle cx="14.5" cy="17" r="2.8" fill={color} />
          <circle cx="21.5" cy="17" r="2.8" fill={color} />
          <path d="M16.5 21.5L18 23.5l1.5-2" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "lotus":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M18 9c3.5 4.5 3.5 11.5 0 16-3.5-4.5-3.5-11.5 0-16z" fill={color} />
          <path d="M18 25c-6 0-10-3.5-10-8.5 3.5.5 6.5 2.5 10 8.5z" fill={color} fillOpacity="0.82" />
          <path d="M18 25c6 0 10-3.5 10-8.5-3.5.5-6.5 2.5-10 8.5z" fill={color} fillOpacity="0.82" />
        </svg>
      );
    case "spark":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M20 6L9 20h7l-1 10 12-14h-7l0-10z" fill={color} />
        </svg>
      );
    case "bot":
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="9" y="12" width="18" height="14" rx="4" stroke={color} strokeWidth="2.4" />
          <path d="M18 7v5" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="14.5" cy="19" r="1.8" fill={color} />
          <circle cx="21.5" cy="19" r="1.8" fill={color} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M10 25C10 15 17 9 27 9c0 10-6 17-17 16z" fill={color} />
          <path d="M10 25l9-9" stroke="#15803d" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function UserAvatar({
  avatarUrl,
  name,
  size = 40,
  className = "",
}: {
  avatarUrl?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const baseStyle: CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
    fontWeight: 800,
    fontSize: `${Math.max(11, Math.round(size * 0.36))}px`,
    letterSpacing: "-0.02em",
    userSelect: "none",
  };

  if (isSafeImageAvatar(avatarUrl)) {
    return (
      <span className={`tf-avatar ${className}`} style={{ ...baseStyle, background: "var(--surface-alt)" }}>
        <img
          src={avatarUrl!}
          alt={name}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </span>
    );
  }

  const preset = PRESET_AVATARS.find((item) => item.id === avatarUrl);
  if (preset) {
    return (
      <span
        className={`tf-avatar ${className}`}
        style={{ ...baseStyle, background: preset.bg, padding: `${Math.max(2, Math.round(size * 0.14))}px` }}
        title={preset.label}
      >
        <PresetGlyph symbol={preset.symbol} color={preset.accent} />
      </span>
    );
  }

  return (
    <span
      className={`tf-avatar ${className}`}
      style={{
        ...baseStyle,
        background: "linear-gradient(135deg, var(--purple), #4338ca)",
        color: "#ffffff",
      }}
    >
      {initialsForName(name)}
    </span>
  );
}
