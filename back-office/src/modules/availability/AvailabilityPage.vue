<template>
  <main ref="desktopScroll" class="availability-page">
    <OperationsPageHeader
      ref="header"
      class="availability-title"
      title="Доступность"
    />
    <div ref="mobileScroll" class="availability-scroll">
      <AvailabilityFilters
        v-if="!readFailure"
        :groups="availability.groups"
        :selected="availability.selectedGroup"
        @select="availability.selectGroup"
      />
      <div class="availability-content">
        <OperationsSkeleton
          v-if="showSkeleton"
          label="Загрузка доступности"
          v-bind="SKELETON_SHAPES.rows"
        />
        <OperationsScreenState
          v-else-if="readFailure"
          :read-failure="readFailure"
          description="Не удалось загрузить доступность. Попробуйте ещё раз."
          :action-disabled="refreshDisabled"
          announce
          @action="availability.refresh"
        />
        <OperationsScreenState
          v-else-if="empty"
          :icon="emptyIcon"
          title="Меню пусто"
        />
        <AvailabilityGroups
          v-else
          :groups="availability.visibleGroups"
          :pending-change="availability.pendingChange"
          :disabled="commandsDisabled"
          @toggle="availability.toggle"
        />
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  useTemplateRef,
  watch,
} from "vue";
import OperationsScreenState from "../../shared/ui/operations/OperationsScreenState.vue";
import OperationsPageHeader from "../../shared/ui/operations/OperationsPageHeader.vue";
import type { OperationsPageHeaderHandle } from "../../shared/ui/operations/OperationsPageHeader.types";
import OperationsSkeleton from "../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../shared/ui/operations/OperationsSkeleton.constants";
import { useOperationsReadState } from "../../shared/ui/operations/useOperationsReadState";
import { useAvailabilityStore } from "./availability.store";
import AvailabilityFilters from "./components/AvailabilityFilters.vue";
import AvailabilityGroups from "./components/AvailabilityGroups.vue";
import emptyIcon from "./components/assets/empty.svg";
import type {
  AvailabilityPageProps,
  AvailabilityScrollElement,
} from "./AvailabilityPage.types";

const props = defineProps<AvailabilityPageProps>();
const emit = defineEmits<{ sessionExpired: [] }>();
const availability = useAvailabilityStore();
const header = useTemplateRef<OperationsPageHeaderHandle>("header");
const desktopScroll =
  useTemplateRef<AvailabilityScrollElement>("desktopScroll");
const mobileScroll = useTemplateRef<AvailabilityScrollElement>("mobileScroll");
let disposed = false;

const readFailure = useOperationsReadState(
  () =>
    availability.phase === "error" ||
    (availability.stale && availability.pendingChange === null),
  () => availability.readRevision,
);
const showSkeleton = computed(
  () =>
    readFailure.value !== "offline" &&
    (availability.phase === "idle" || availability.phase === "loading"),
);
const empty = computed(
  () => availability.phase === "ready" && availability.groups.length === 0,
);
const commandsDisabled = computed(
  () =>
    availability.pendingChange !== null ||
    availability.phase !== "ready" ||
    availability.stale ||
    availability.sessionExpired,
);
const refreshDisabled = computed(
  () =>
    availability.phase === "loading" ||
    availability.sessionExpired ||
    availability.pendingChange !== null,
);

watch(
  () => availability.sessionExpired,
  (expired) => {
    if (expired) {
      emit("sessionExpired");
    }
  },
);

function restoreScroll() {
  if (desktopScroll.value !== null) {
    desktopScroll.value.scrollTop = availability.scrollPosition.desktop;
  }

  if (mobileScroll.value !== null) {
    mobileScroll.value.scrollTop = availability.scrollPosition.mobile;
  }
}

function rememberScroll() {
  if (desktopScroll.value !== null && mobileScroll.value !== null) {
    availability.rememberScroll(props.context.identityId, {
      desktop: desktopScroll.value.scrollTop,
      mobile: mobileScroll.value.scrollTop,
    });
  }
}

onMounted(async () => {
  globalThis.document.title = "Доступность — Expressa";
  await nextTick();

  if (disposed) {
    return;
  }

  header.value?.focusHeading();
  restoreScroll();
  await availability.activate(props.context);
});

onScopeDispose(() => {
  disposed = true;
  rememberScroll();
  availability.deactivate();
});
</script>

<style scoped>
.availability-page {
  display: flex;
  flex: 1;
  min-width: 0;
  height: 100dvh;
  flex-direction: column;
  padding: 24px;
  background: var(--color-surface);
  overflow: auto;
}
.availability-title {
  width: 100%;
  max-width: 960px;
}
@media (min-width: 768px) {
  .availability-title {
    padding-bottom: 16px;
  }
}
.availability-scroll {
  min-width: 0;
  width: 100%;
  max-width: 960px;
}
.availability-content {
  padding-top: 16px;
}
@media (max-width: 767px) {
  .availability-page {
    height: calc(100dvh - 60px);
    padding: 0;
    overflow: hidden;
    background: var(--color-background);
  }
  .availability-scroll {
    flex: 1;
    overflow: auto;
  }
  .availability-content {
    padding: 16px;
  }
}
</style>
