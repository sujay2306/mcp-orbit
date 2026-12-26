<template>
  <a class="star" href="https://github.com/sujay2306/mcp-orbit" target="_blank" rel="noopener" aria-label="Star mcp-orbit on GitHub">
    <svg class="icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8l-6.2 3.3L7 14.2 2 9.3l6.9-1z"/></svg>
    <span class="text">Star on GitHub</span>
    <span class="gh vpi-social-github" aria-hidden="true" />
  </a>
</template>

<style scoped>
.star {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  order: 1;
  height: 34px;
  margin-right: 12px;
  padding: 0 14px 0 12px;
  overflow: hidden;
  border-radius: 999px;
  background: linear-gradient(135deg, #8b5cf6, #6d28d9);
  box-shadow: 0 0 0 1px rgba(167, 139, 250, 0.45), 0 4px 16px rgba(124, 58, 237, 0.35);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  transition: transform 0.2s, box-shadow 0.2s;
}
.star:hover {
  transform: translateY(-1px);
  box-shadow: 0 0 0 1px rgba(196, 181, 253, 0.8), 0 6px 22px rgba(124, 58, 237, 0.55);
}
/* a light sweep across the button every few seconds */
.star::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, 0.35) 50%, transparent 65%);
  transform: translateX(-120%);
  animation: sweep 4.5s ease-in-out infinite;
}
.icon {
  color: #fcd34d;
  filter: drop-shadow(0 0 4px rgba(252, 211, 77, 0.7));
  animation: twinkle 2.4s ease-in-out infinite;
  transition: transform 0.3s;
}
.star:hover .icon { animation: none; transform: scale(1.25) rotate(72deg); }
/* --icon comes from the theme's .vpi-social-github class */
.gh {
  width: 16px;
  height: 16px;
  background: currentColor;
  opacity: 0.9;
  -webkit-mask: var(--icon) no-repeat center / contain;
  mask: var(--icon) no-repeat center / contain;
}
@keyframes sweep {
  0%, 60% { transform: translateX(-120%); }
  100% { transform: translateX(120%); }
}
@keyframes twinkle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.18); }
}
@media (prefers-reduced-motion: reduce) {
  .star::after, .icon { animation: none; }
}
@media (max-width: 480px) {
  .text { display: none; }
  .star { margin-right: 4px; padding: 0 10px; }
}
</style>
