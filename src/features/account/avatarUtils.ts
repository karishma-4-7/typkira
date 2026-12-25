export interface PresetAvatar {
  id: string;
  label: string;
  bg: string;
  accent: string;
  symbol: string;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: "preset:scholar", label: "Scholar", bg: "linear-gradient(135deg, #6366f1, #8b5cf6)", accent: "#eef2ff", symbol: "scholar" },
  { id: "preset:astro", label: "Pilot", bg: "linear-gradient(135deg, #0ea5e9, #2563eb)", accent: "#e0f2fe", symbol: "astro" },
  { id: "preset:fox", label: "Swift", bg: "linear-gradient(135deg, #f97316, #ea580c)", accent: "#fff7ed", symbol: "fox" },
  { id: "preset:owl", label: "Focus", bg: "linear-gradient(135deg, #14b8a6, #0f766e)", accent: "#f0fdfa", symbol: "owl" },
  { id: "preset:lotus", label: "Calm", bg: "linear-gradient(135deg, #ec4899, #be185d)", accent: "#fdf2f8", symbol: "lotus" },
  { id: "preset:spark", label: "Bolt", bg: "linear-gradient(135deg, #eab308, #d97706)", accent: "#fefce8", symbol: "spark" },
  { id: "preset:bot", label: "Synth", bg: "linear-gradient(135deg, #475569, #1e293b)", accent: "#f1f5f9", symbol: "bot" },
  { id: "preset:leaf", label: "Zen", bg: "linear-gradient(135deg, #22c55e, #15803d)", accent: "#f0fdf4", symbol: "leaf" },
];

export function isSafeImageAvatar(value?: string | null): boolean {
  if (!value) return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function initialsForName(name: string): string {
  const parts = (name || "U").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || "U").slice(0, 2).toUpperCase();
}

export async function compressAvatarFile(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
    throw new Error("Please select a PNG, JPG, or WebP image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image must be smaller than 5 MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read this image file."));
      el.src = objectUrl;
    });
    const maxDim = 224;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image compression is unavailable.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let dataUrl = canvas.toDataURL("image/webp", 0.82);
    if (dataUrl.length > 210000 || !dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    }
    if (dataUrl.length > 220000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.6);
    }
    if (dataUrl.length > 235000) {
      throw new Error("Compressed image is still too large. Pick a simpler image.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
