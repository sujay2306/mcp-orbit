const COLOURS = ["#7c3aed", "#a78bfa", "#c4b5fd", "#f0abfc", "#fbbf24", "#34d399"];
const DURATION_MS = 3000;
const CHEER_MS = 4000;

/** A big message in the middle of the page, with confetti. It never blocks clicks and goes away by itself. */
export function celebrate(message: string) {
  document.querySelector(".cheer")?.remove();
  const el = document.createElement("div");
  el.className = "cheer";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), CHEER_MS);
  confetti();
}

/** Two bursts of confetti over the page. Does nothing for people who prefer reduced motion. */
function confetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = window.devicePixelRatio || 1;
  canvas.width = w * scale;
  canvas.height = h * scale;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50";
  ctx.scale(scale, scale);
  document.body.append(canvas);

  const bits = Array.from({ length: 160 }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
    const speed = Math.sqrt(h) * (22 + Math.random() * 22);
    return {
      x: left ? 0 : w,
      y: h * 0.85,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 6,
      spin: Math.random() * 6,
      colour: COLOURS[i % COLOURS.length],
    };
  });

  const start = performance.now();
  let last = start;
  const frame = (now: number) => {
    const t = now - start;
    if (t >= DURATION_MS) return canvas.remove();
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.min(1, (DURATION_MS - t) / 600);
    for (const b of bits) {
      b.vx *= 1 - 0.9 * dt;
      b.vy += h * 1.1 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin + t / 180);
      ctx.fillStyle = b.colour;
      ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
