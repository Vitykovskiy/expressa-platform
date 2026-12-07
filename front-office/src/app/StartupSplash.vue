<template>
  <div class="startup-splash" role="status">
    <span class="d-sr-only">Загрузка</span>
    <picture class="startup-splash__artwork">
      <source
        :srcset="animation"
        media="(prefers-reduced-motion: no-preference)"
      />
      <img
        :src="poster"
        width="390"
        height="844"
        alt=""
        @load="startCycle"
        @error="startCycle"
      />
    </picture>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onScopeDispose } from "vue";

import animation from "./assets/startup-kiosk.gif";
import poster from "./assets/startup-kiosk.png";
import {
  startupArtworkTimeoutMs,
  startupCycleDurationMs,
} from "./StartupSplash.constants";

const emit = defineEmits<{ cycleComplete: [] }>();
let cycleStarted = false;
let completionTimer: number | undefined;

function completeCycle() {
  cycleStarted = true;
  emit("cycleComplete");
}

function startCycle() {
  if (cycleStarted) {
    return;
  }

  cycleStarted = true;
  window.clearTimeout(completionTimer);
  completionTimer = window.setTimeout(completeCycle, startupCycleDurationMs);
}

onMounted(() => {
  if (!cycleStarted) {
    // Если арт не загрузился, готовое приложение всё равно должно открыться.
    completionTimer = window.setTimeout(completeCycle, startupArtworkTimeoutMs);
  }
});

onScopeDispose(() => window.clearTimeout(completionTimer));
</script>

<style scoped>
.startup-splash {
  position: fixed;
  z-index: 3000;
  inset: 0;
  display: grid;
  place-items: center;
  background: var(--customer-background);
}

.startup-splash__artwork {
  width: min(100%, 390px);
}

.startup-splash__artwork img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 100dvh;
  object-fit: contain;
}
</style>
