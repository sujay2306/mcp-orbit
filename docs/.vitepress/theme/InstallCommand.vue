<script setup lang="ts">
import { onMounted, ref } from "vue";

const command = "npx mcp-orbit-gateway start";
const copied = ref(false);
const downloads = ref<string | null>(null);

// Live count from npm. Without an answer the page simply doesn't show it.
onMounted(async () => {
  try {
    const res = await fetch("https://api.npmjs.org/downloads/point/last-week/mcp-orbit-gateway");
    const n = res.ok ? (await res.json()).downloads : null;
    if (typeof n === "number" && n > 0) {
      // Round down to the hundred (502 -> "500+"); small counts stay exact.
      downloads.value = n < 100 ? String(n) : `${(Math.floor(n / 100) * 100).toLocaleString("en-US")}+`;
    }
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
    <div class="terminal">
      <div class="bar">
        <span class="dots" aria-hidden="true"><i /><i /><i /></span>
        <span class="title">Runs on your machine</span>
        <button type="button" aria-label="Copy install command" @click="copy">
          <span aria-live="polite">{{ copied ? "Copied" : "Copy" }}</span>
        </button>
      </div>
      <pre><code><span class="prompt" aria-hidden="true">$ </span><b>{{ command }}</b></code></pre>
      <a class="npm" href="https://www.npmjs.com/package/mcp-orbit-gateway" target="_blank" rel="noreferrer">
        <span>View on npm</span>
        <span v-if="downloads !== null" class="downloads"><b>{{ downloads }}</b> downloads last week</span>
      </a>
    </div>
    <div class="listed">
      <p class="label"><span>Listed on</span></p>
      <div class="pills">
        <a href="https://mcpservers.org/servers/sujay2306/mcp-orbit" target="_blank" rel="noopener">
          <img src="/mcpservers-icon.png" alt="" width="20" height="20" />mcpservers.org
        </a>
        <a href="https://glama.ai/mcp/servers/sujay2306/mcp-orbit" target="_blank" rel="noopener">
          <img src="/glama-icon.svg" alt="" width="20" height="20" />Glama
        </a>
        <a href="https://m8ven.ai/mcp/sujay2306/mcp-orbit?s=docs" target="_blank" rel="noopener">
          <img src="/m8ven-icon.png" alt="" width="20" height="20" />M8ven
        </a>
        <a href="https://mcprush.com/to/sujay2306-orbit-mcp?ref=badge" target="_blank" rel="noopener">
          <img src="/mcprush-icon.png" alt="" width="20" height="20" />mcprush
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.install { width: 100%; text-align: center; container-type: inline-size; }
.listed { margin-top: 20px; }
.label {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 12px;
  color: var(--vp-c-text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
  line-height: 16px;
  text-transform: uppercase;
}
.label::before, .label::after { content: ""; flex: 1; height: 1px; background: var(--vp-c-divider); }
/* Two even columns by default; one row once all four fit. No orphan pill either way. */
.pills { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
@container (min-width: 470px) {
  .pills { grid-template-columns: repeat(4, auto); justify-content: space-between; }
}
.pills a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 5px 12px 5px 7px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  transition: border-color 0.2s, color 0.2s;
}
.pills a:hover { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
.pills img { width: 20px; height: 20px; padding: 2px; border-radius: 6px; background: #fff; }
.terminal {
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  text-align: left;
}
.bar, .npm {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px 10px 18px;
}
.bar { border-bottom: 1px solid var(--vp-c-divider); }
.dots { display: flex; gap: 7px; }
.title { margin-right: auto; font-size: 13px; font-weight: 500; color: var(--vp-c-text-2); }
.dots i { width: 10px; height: 10px; border-radius: 50%; }
.dots i:nth-child(1) { background: #ff5f57; }
.dots i:nth-child(2) { background: #febc2e; }
.dots i:nth-child(3) { background: #28c840; }
button {
  min-width: 70px;
  padding: 3px 12px;
  border-radius: 7px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 13px;
  font-weight: 600;
}
button:hover { color: var(--vp-c-brand-2); }
pre {
  margin: 0;
  padding: 20px 18px;
  overflow-x: auto;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 1.75;
  color: var(--vp-c-text-1);
}
pre b { font-size: 16px; font-weight: 600; }
.prompt { color: var(--vp-c-brand-1); user-select: none; }
.npm { flex-wrap: wrap; gap: 0 12px; padding-right: 18px; border-top: 1px solid var(--vp-c-divider); font-size: 13px; }
.npm > span:first-child { color: var(--vp-c-brand-1); font-weight: 600; }
.downloads { color: var(--vp-c-brand-1); }
.downloads b { font-size: 17px; font-weight: 700; }
.npm:hover > span:first-child { text-decoration: underline; }
@media (min-width: 960px) and (max-width: 1150px) {
  pre { font-size: 11px; }
  pre b { font-size: 14px; }
}
@media (max-width: 640px) {
  pre { padding: 16px 14px; font-size: 11.5px; }
  pre b { font-size: 14px; }
}
</style>
