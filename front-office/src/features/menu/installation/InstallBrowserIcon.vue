<template>
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 32 32">
    <g v-if="browser === 'telegram'">
      <circle cx="16" cy="16" r="15.5" fill="#199fdf" />
      <path
        fill="#fff"
        d="M6 15.8 24 8.9q1.2-.4.9 1.2l-2.8 13.7q-.3 1.3-1.5.6l-6-4.5q-.7-.5.1-1.3l6.7-6.1q.5-.5-.1-.3l-9.1 5.9q-.7.4-1.3.2l-4.7-1.5q-1.4-.4-.2-1Z"
      />
    </g>
    <g v-else-if="browser === 'safari'">
      <circle cx="16" cy="16" r="15" fill="#168bed" stroke="#8bd4ff" />
      <circle
        cx="16"
        cy="16"
        r="12.8"
        fill="none"
        stroke="#dbf8ff"
        stroke-width="2.7"
        stroke-dasharray=".85 1.83"
      />
      <path d="m26 6-7.8 12.2-4.4-4.4Z" fill="#f23346" />
      <path d="m6 26 7.8-12.2 4.4 4.4Z" fill="#fff" />
    </g>
    <g v-else-if="browser === 'chrome'">
      <path d="M2.6 8.4A15.4 15.4 0 0 1 29.4 8.4H16L10 21Z" fill="#ed4439" />
      <path
        d="M29.4 8.4A15.4 15.4 0 0 1 16 31.4l6.8-12L16 8.4Z"
        fill="#fbbc04"
      />
      <path d="M16 31.4A15.4 15.4 0 0 1 2.6 8.4l7.2 12h12.8Z" fill="#23a65a" />
      <circle
        cx="16"
        cy="16"
        r="6.6"
        stroke="white"
        stroke-width="1.8"
        fill="#3887ef"
      />
    </g>
    <g v-else-if="browser === 'firefox'">
      <circle cx="16" cy="17.5" r="13" fill="#673dec" />
      <path
        d="M14 1c5 7 12 7 10 16 3-2 3-7 2-9 10 10 1 24-12 23C1 30-3 15 6 7l.7 4 5-1-1 3 4 3-3 1c-1 5 7 8 10 2 2-6-8-8-7-18Z"
        fill="#ff6d13"
      />
      <path
        d="M6 7c-6 19 22 25 20 4 8 21-24 26-25 8Q1 12 6 7Z"
        fill="#f52d57"
      />
      <path d="M14 1q11 4 12 15Q24 10 17 9Z" fill="#ffb515" />
    </g>
    <g v-else-if="browser === 'samsung'">
      <circle cx="16" cy="16" r="13.3" fill="#7452e9" />
      <path fill="#a794ff" d="M5.3 13A11.6 11.6 0 0 1 22 6Q9 5 6 18Z" />
      <path
        d="M4 15C-5 23 5 25 18 20S35 8 27 10"
        stroke="#e6e3ff"
        stroke-width="2.4"
        fill="none"
        stroke-linecap="round"
      />
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { InstallBrowser } from "./install-hint.types";

defineProps<{ browser: InstallBrowser }>();
</script>
