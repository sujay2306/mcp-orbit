<script setup lang="ts">
import { ref } from "vue";

const command = "npx mcp-orbit-gateway start";
const copied = ref(false);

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
    <p>Needs Node.js 22.13 or newer. Then open the dashboard at http://127.0.0.1:8080</p>
  </div>
</template>

<style scoped>
.install { margin-top: 28px; }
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
  font-size: 16px;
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
button:hover { color: var(--vp-c-brand-2); }
p { margin-top: 10px; font-size: 13px; color: var(--vp-c-text-2); }
@media (max-width: 640px) {
  .box { gap: 8px; padding-left: 12px; }
  code { font-size: 13px; }
}
</style>
