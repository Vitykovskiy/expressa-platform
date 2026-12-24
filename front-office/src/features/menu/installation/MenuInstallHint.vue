<template>
  <aside class="install-hint" aria-label="Установка приложения">
    <UiBtn
      ref="trigger"
      class="install-hint__action"
      :aria-label="actionLabel"
      :loading="hint.pending.value"
      @click="open"
    >
      <img
        class="install-hint__icon"
        src="/icon-kiosk-192.png"
        alt=""
        width="44"
        height="44"
      />
      <span class="install-hint__text">
        <strong>Меню в одно касание</strong>
        <span class="install-hint__link">{{ actionLabel }}</span>
      </span>
    </UiBtn>
    <UiIconBtn
      class="install-hint__dismiss"
      aria-label="Скрыть карточку установки"
      :disabled="hint.pending.value"
      @click="dismiss"
    >
      <X :size="21" aria-hidden="true" />
    </UiIconBtn>
    <UiDialog
      v-model="showGuide"
      label="Как добавить «Экспрессу» на телефон"
      content-class="menu-install-dialog"
      width="100%"
      max-width="30rem"
      :viewport-margin="0"
      transition="slide-y-reverse-transition"
      :return-focus-to="trigger"
    >
      <MenuInstallGuide :guide="hint.guide" @close="showGuide = false" />
    </UiDialog>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from "vue";
import { X } from "lucide-vue-next";
import { useUpdateBlocker } from "@/shared/useUpdateBlocker";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiDialog from "@/shared/ui/customer/dialog/UiDialog.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import MenuInstallGuide from "./MenuInstallGuide.vue";
import type { InstallHint } from "./install-hint.types";

const { hint } = defineProps<{ hint: InstallHint }>();
const trigger = useTemplateRef<InstanceType<typeof UiBtn>>("trigger");
const showGuide = ref(false);
const actionLabel = computed(() =>
  hint.canPrompt.value || hint.pending.value
    ? "Установить приложение"
    : "Как добавить на телефон",
);

useUpdateBlocker(() => showGuide.value || hint.pending.value);

async function open(): Promise<void> {
  if (hint.pending.value) {
    return;
  }

  const prompted = hint.canPrompt.value && (await hint.showPrompt());

  showGuide.value = !prompted;
}

function dismiss(): void {
  hint.dismiss();
  document.getElementById("menu-root-title")?.focus({ preventScroll: true });
}
</script>

<style scoped>
.install-hint {
  display: flex;
  align-items: center;
  gap: var(--customer-space-3);
  margin-bottom: var(--customer-space-8);
  padding: var(--customer-space-3) var(--customer-space-3)
    var(--customer-space-3) var(--customer-space-7);
  background: var(--customer-color-blue-700);
  border-radius: var(--customer-radius);
}
.install-hint__action {
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
  gap: var(--customer-space-5);
  padding-block: var(--customer-space-5);
  text-align: left;
}
.install-hint__icon {
  flex: none;
  width: min(12vw, var(--customer-space-12) * 2);
  height: auto;
  border-radius: var(--customer-radius-sm);
}
.install-hint__text {
  display: grid;
  gap: var(--customer-space-3);
  font-size: var(--customer-font-size-md);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}
.install-hint__text strong {
  font-weight: var(--customer-font-weight-extrabold);
}
.install-hint__link {
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-bold);
  color: color-mix(
    in srgb,
    var(--customer-primary) 20%,
    var(--customer-surface)
  );
  text-decoration: underline;
  text-underline-offset: var(--customer-space-2);
}
.install-hint__dismiss {
  flex: none;
  border: 0;
  background: transparent;
}
:global(.menu-install-dialog) {
  align-self: flex-end;
  margin: 0;
  max-height: calc(100% - env(safe-area-inset-top) - var(--customer-space-9));
}
</style>
