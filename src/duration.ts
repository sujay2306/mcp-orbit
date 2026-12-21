/** Parse a duration like "90s", "30m", "1h", "7d" or a number of seconds. Returns seconds. */
export function parseDuration(v: string | number): number {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return Math.floor(v);
  const m = /^\s*(\d+)\s*([smhdw])\s*$/i.exec(String(v));
  if (!m) throw new Error(`invalid duration "${v}": use e.g. 30m, 1h, 7d`);
  const mult = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[m[2].toLowerCase() as "s"]!;
  const secs = Number(m[1]) * mult;
  if (secs < 1 || secs > 366 * 86400) throw new Error("duration must be between 1s and 366d");
  return secs;
}
