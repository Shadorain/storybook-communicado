/** Stable hue per reviewer name, shared by preview pins and manager avatars. */
export function authorHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}

export function authorColor(name: string): string {
  return `hsl(${authorHue(name)} 70% 45%)`;
}

/** Up to two initials: "Ana Lima" → "AL", "ana" → "A". */
export function authorInitials(name: string): string {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length === 1 ? words[0][0] : words[0][0] + words[words.length - 1][0]).toUpperCase();
}
