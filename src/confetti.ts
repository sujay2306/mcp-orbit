import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const COLOURS = [141, 135, 99, 183, 219, 255];
const SHAPES = ["●", "▪", "◆", "✦", "•", "*"];
const ROWS = 9;
const FRAMES = 24;
const FRAME_MS = 45;

/** True the first time on this machine, and only for a person at a terminal: not CI, Docker or piped output. */
function firstTime(): boolean {
  const out = process.stdout;
  if (!out.isTTY || (out.columns ?? 0) < 40 || (out.rows ?? 0) < ROWS + 4) return false;
  if (process.env.CI || process.env.NO_COLOR || process.env.TERM === "dumb" || existsSync("/.dockerenv")) return false;
  try {
    const dir = join(homedir(), ".mcp-orbit");
    mkdirSync(dir, { recursive: true });
    // "wx" fails if the file exists. If it cannot be written at all, skip the confetti rather than repeat it.
    writeFileSync(join(dir, "welcomed"), "", { flag: "wx" });
    return true;
  } catch {
    return false;
  }
}

/** A one-second burst of confetti the first time someone starts the gateway. Leaves the screen as it found it. */
export async function welcome(): Promise<void> {
  if (!firstTime()) return;
  const width = Math.min(process.stdout.columns, 80) - 1;
  const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const bits = Array.from({ length: 70 }, () => ({
    x: width / 2,
    y: ROWS - 1,
    vx: (Math.random() - 0.5) * width * 0.09,
    vy: -0.5 - Math.random() * 0.9,
    text: `\x1b[38;5;${pick(COLOURS)}m${pick(SHAPES)}\x1b[0m`,
  }));
  const restore = () => process.stdout.write(`\x1b[${ROWS}A\r\x1b[J\x1b[?25h`);
  const interrupted = () => (restore(), process.exit(130));

  process.stdout.write("\x1b[?25l" + "\n".repeat(ROWS));
  process.once("SIGINT", interrupted);
  for (let f = 0; f < FRAMES; f++) {
    const grid = Array.from({ length: ROWS }, () => Array<string>(width).fill(" "));
    for (const b of bits) {
      const [x, y] = [Math.round(b.x), Math.round(b.y)];
      if (x >= 0 && x < width && y >= 0 && y < ROWS) grid[y][x] = b.text;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.94;
      b.vy += 0.09;
    }
    process.stdout.write(`\x1b[${ROWS}A` + grid.map((row) => `\r\x1b[2K${row.join("")}\n`).join(""));
    await new Promise((r) => setTimeout(r, FRAME_MS));
  }
  process.off("SIGINT", interrupted);
  restore();
}
