<script setup lang="ts">
import { useData } from "vitepress";

const { frontmatter } = useData();

// Fixed values (not Math.random) so server and client render the same markup.
const meteors = [
  { top: -4, left: 18, delay: 0.0, dur: 7.5 },
  { top: 8, left: 46, delay: 2.4, dur: 9.0 },
  { top: -10, left: 64, delay: 5.1, dur: 8.2 },
  { top: 14, left: 82, delay: 1.2, dur: 10.0 },
  { top: 2, left: 92, delay: 6.8, dur: 7.8 },
  { top: 22, left: 30, delay: 3.9, dur: 11.0 },
  { top: -6, left: 74, delay: 8.6, dur: 9.4 },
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
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 6px 1px color-mix(in srgb, var(--vp-c-brand-1) 60%, transparent);
  opacity: 0;
  transform: rotate(215deg);
  animation: fall linear infinite;
}
.meteor::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 0;
  width: 130px;
  height: 1px;
  transform: translateY(-50%);
  background: linear-gradient(90deg, var(--vp-c-brand-1), transparent);
  opacity: 0.7;
}
@keyframes fall {
  0% { opacity: 0; transform: rotate(215deg) translateX(0); }
  6% { opacity: 0.9; }
  45% { opacity: 0.9; }
  60% { opacity: 0; transform: rotate(215deg) translateX(-900px); }
  100% { opacity: 0; transform: rotate(215deg) translateX(-900px); }
}
@media (prefers-reduced-motion: reduce) {
  .meteors { display: none; }
}
</style>
