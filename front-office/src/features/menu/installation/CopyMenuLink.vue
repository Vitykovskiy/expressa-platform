<template>
  <div aria-live="polite">
    <UiBtn
      class="copy-link"
      :class="{ 'copy-link--done': state === 'copied' }"
      :loading="state === 'copying'"
      @click="copy"
    >
      <Check v-if="state === 'copied'" aria-hidden="true" :size="19" />
      <Copy v-else aria-hidden="true" :size="19" />
      {{ state === "copied" ? "Ссылка скопирована" : "Скопировать ссылку" }}
    </UiBtn>
    <p v-if="state === 'manual'" class="copy-link__manual">
      Не удалось скопировать. Нажмите и удерживайте ссылку, чтобы скопировать её
      вручную.
      <span>{{ menuUrl }}</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Check, Copy } from "lucide-vue-next";
import { routePaths } from "@/shared/config/customer-routes.constants";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";

const menuUrl = new URL(routePaths.home, window.location.origin).href;
const state = ref<"ready" | "copying" | "copied" | "manual">("ready");

async function copy(): Promise<void> {
  if (state.value === "copying") {
    return;
  }

  state.value = "copying";

  try {
    await navigator.clipboard.writeText(menuUrl);
    state.value = "copied";
  } catch {
    state.value = "manual";
  }
}
</script>

<style scoped>
.copy-link {
  gap: var(--customer-space-5);
  width: 100%;
  padding: var(--customer-space-7);
  border-radius: var(--customer-radius-md);
  color: var(--customer-text);
  background: var(--customer-background);
  font-weight: var(--customer-font-weight-extrabold);
}
.copy-link--done {
  color: var(--customer-color-success-text);
  background: var(--customer-color-success-surface);
}
.copy-link__manual {
  margin: var(--customer-space-6) 0 0;
  font-size: var(--customer-font-size-body);
}
.copy-link__manual span {
  display: block;
  margin-top: var(--customer-space-3);
  font-weight: var(--customer-font-weight-extrabold);
  user-select: all;
  -webkit-user-select: all;
}
</style>
