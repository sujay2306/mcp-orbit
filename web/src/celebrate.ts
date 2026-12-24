const SHOW_MS = 4000;

/** A big message in the middle of the page. It never blocks clicks and goes away by itself. */
export function celebrate(message: string) {
  document.querySelector(".cheer")?.remove();
  const el = document.createElement("div");
  el.className = "cheer";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), SHOW_MS);
}
