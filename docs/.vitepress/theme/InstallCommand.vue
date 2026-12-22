<script setup lang="ts">
import { onMounted, ref } from "vue";

const command = "npx mcp-orbit-gateway start";
const copied = ref(false);
const downloads = ref<number | null>(null);

// Live count from npm. Without an answer the page simply doesn't show it.
onMounted(async () => {
  try {
    const res = await fetch("https://api.npmjs.org/downloads/point/last-month/mcp-orbit-gateway");
    const n = res.ok ? (await res.json()).downloads : null;
    if (typeof n === "number" && n > 0) downloads.value = n;
  } catch {}
});

async function copy() {
  try {
    await navigator.clipboard.writeText(command);
  } catch {
    return; // clipboard blocked: the text can still be selected by hand
  }
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
  <div class="install">
    <div class="box">
      <code><span class="prompt" aria-hidden="true">$ </span>{{ command }}</code>
      <button type="button" aria-label="Copy install command" @click="copy">
        <span aria-live="polite">{{ copied ? "Copied" : "Copy" }}</span>
      </button>
    </div>
    <p>
      <a href="https://www.npmjs.com/package/mcp-orbit-gateway" target="_blank" rel="noreferrer">View on npm</a>
      <template v-if="downloads !== null"><span aria-hidden="true"> · </span>{{ downloads.toLocaleString("en-US") }} downloads in the last 30 days</template>
    </p>
    <p>
      Needs Node.js 22.13 or newer. Then open the dashboard at http://127.0.0.1:8080
    </p>
  </div>
</template>

<style scoped>
.install { padding: 0 24px 56px; text-align: center; }
.box {
  display: inline-flex;
  align-items: center;
  gap: 16px;
  max-width: 100%;
  padding: 8px 8px 8px 18px;
  border: 1px solid var(--vp-c-brand-1);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
}
code {
  overflow-x: auto;
  white-space: nowrap;
  font-family: var(--vp-font-family-mono);
  font-size: 18px;
  color: var(--vp-c-text-1);
}
.prompt { color: var(--vp-c-brand-1); user-select: none; }
button {
  flex: none;
  min-width: 72px;
  padding: 6px 12px;
  border-radius: 8px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 14px;
  font-weight: 600;
}
a { color: var(--vp-c-brand-1); font-weight: 600; }
a:hover { text-decoration: underline; }
button:hover { color: var(--vp-c-brand-2); }
p { margin-top: 8px; font-size: 13px; color: var(--vp-c-text-2); }
@media (max-width: 640px) {
  .box { gap: 8px; padding-left: 12px; }
  code { font-size: 13px; }
}
</style>
