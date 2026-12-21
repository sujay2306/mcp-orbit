<script setup lang="ts">
import { useData } from "vitepress";

const { frontmatter } = useData();

// Fixed values (not Math.random) so server and client render the same markup.
// Meteors travel down and to the right, so they start along the top edge and the
// left edge: that way they cross narrow phone screens as well as wide monitors.
const meteors = [
  { top: -5, left: -10, delay: 0.0, dur: 6.5 },
  { top: -5, left: 20, delay: 1.6, dur: 7.5 },
  { top: -5, left: 50, delay: 3.1, dur: 6.8 },
  { top: 15, left: -10, delay: 0.8, dur: 8.0 },
  { top: 35, left: -10, delay: 4.4, dur: 7.2 },
  { top: -5, left: 75, delay: 5.6, dur: 9.0 },
  { top: 55, left: -10, delay: 2.5, dur: 8.6 },
  { top: -5, left: 5, delay: 6.9, dur: 7.8 },
];
</script>

<template>
  <div v-if="frontmatter.layout === 'home'" class="meteors" aria-hidden="true">
    <span
      v-for="(m, i) in meteors"
      :key="i"
      class="meteor"
      :style="{ top: m.top + '%', left: m.left + '%', animationDelay: m.delay + 's', animationDuration: m.dur + 's' }"
    />
  </div>
</template>

<style scoped>
.meteors {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}
.meteor {
  position: absolute;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 8px 2px color-mix(in srgb, var(--vp-c-brand-1) 55%, transparent);
  opacity: 0;
  transform: rotate(215deg);
  animation: fall linear infinite;
}
.meteor::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 0;
  width: clamp(80px, 18vw, 150px);
  height: 1.5px;
  transform: translateY(-50%);
  background: linear-gradient(90deg, var(--vp-c-brand-1), transparent);
}
/* Travel distance follows the screen size, so a meteor crosses a phone screen at a
   visible speed instead of leaving it in a fraction of a second. */
@keyframes fall {
  0% { opacity: 0; transform: rotate(215deg) translateX(0); }
  8% { opacity: 1; }
  55% { opacity: 1; }
  70% { opacity: 0; transform: rotate(215deg) translateX(-140vmax); }
  100% { opacity: 0; transform: rotate(215deg) translateX(-140vmax); }
}
/* With "reduce motion" turned on, keep a few still streaks instead of hiding them. */
@media (prefers-reduced-motion: reduce) {
  .meteor { animation: none; opacity: 0.6; transform: rotate(215deg) translateX(-30vmin); }
  .meteor:nth-child(n + 4) { display: none; }
}
</style>
