<script setup lang="ts">
import { useData } from "vitepress";
import { computed, onBeforeUnmount, ref } from "vue";

const { lang } = useData();

const isZh = computed(() => (lang.value || "").toLowerCase().startsWith("zh"));

const installCmd = "pnpm add @path-ioc/core && pnpm add -D @path-ioc/unplugin";

const copyState = ref<"idle" | "copied" | "failed">("idle");
const statusText = ref("");
let lastAnnounced = "";
let resetTimer: ReturnType<typeof setTimeout> | undefined;

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

function report(ok: boolean) {
  if (resetTimer) clearTimeout(resetTimer);
  copyState.value = "idle";
  statusText.value = "";

  let message = ok ? (isZh.value ? "已复制" : "Copied") : isZh.value ? "复制失败" : "Copy failed";
  if (message === lastAnnounced) message += "\u00A0";
  lastAnnounced = message;

  requestAnimationFrame(() => {
    copyState.value = ok ? "copied" : "failed";
    statusText.value = message;
  });

  resetTimer = setTimeout(() => {
    copyState.value = "idle";
    statusText.value = "";
  }, 2000);
}

async function copyInstallCommand() {
  try {
    await navigator.clipboard.writeText(installCmd);
    report(true);
  } catch {
    report(legacyCopy(installCmd));
  }
}

onBeforeUnmount(() => {
  if (resetTimer) clearTimeout(resetTimer);
});
</script>

<template>
  <div class="pi-hero-install-wrap">
    <div class="pi-hero-install">
      <span class="pi-hero-install-prompt" aria-hidden="true">$</span>
      <code class="pi-hero-install-code">{{ installCmd }}</code>
      <span class="pi-hero-copy-anchor">
        <button
          type="button"
          class="pi-hero-copy-btn"
          :data-copied="copyState === 'copied' ? '' : null"
          :data-failed="copyState === 'failed' ? '' : null"
          :aria-label="isZh ? '复制 Path-IoC 安装命令' : 'Copy Path-IoC install command'"
          @click="copyInstallCommand"
        >
          <svg
            v-if="copyState !== 'copied'"
            class="pi-icon-svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <svg
            v-else
            class="pi-icon-svg pi-icon-ok"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </button>
        <span
          class="pi-hero-copy-tip"
          :class="{ 'is-visible': copyState !== 'idle' }"
          role="status"
          >{{ statusText }}</span
        >
      </span>
    </div>
  </div>
</template>
