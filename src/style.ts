/** Terminal colours. Off when output is piped or NO_COLOR is set; FORCE_COLOR turns them on. */
const enabled = !process.env.NO_COLOR && (!!process.env.FORCE_COLOR || !!process.stdout.isTTY);
const paint = (code: string) => (s: string) => (enabled ? `\x1b[${code}m${s}\x1b[0m` : s);

export const bold = paint("1");
export const dim = paint("2");
export const red = paint("31");
export const green = paint("32");
export const yellow = paint("33");
export const purple = paint("38;5;141");

/** A comet tail that fades into the logo. */
export const comet = () => ["·", "∙", "•"].map((c, i) => paint(`38;5;${[60, 97, 134][i]}`)(c)).join(" ") + " " + purple("◉");

/** Names come from servers and clients, so drop control characters before they reach the terminal. */
export const plain = (s: string) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, "");

/** The closest option, or undefined if nothing is close enough to be a likely typo. */
export function closest(word: string, options: string[]): string | undefined {
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const [best] = options.map((o) => ({ o, d: distance(word, o) })).sort((a, b) => a.d - b.d);
  return best && best.d <= (word.length < 4 ? 1 : 2) ? best.o : undefined;
}
