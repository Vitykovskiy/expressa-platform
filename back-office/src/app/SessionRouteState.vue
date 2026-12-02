<template>
  <main
    class="session-route"
    :class="{ 'session-route--workspace': route.meta.skeleton }"
  >
    <div
      class="session-route__page"
      :class="`session-route__page--${String(route.name)}`"
    >
      <OperationsPageHeader v-if="route.meta.title" :title="route.meta.title" />
      <div class="session-route__body">
        <OperationsScreenState
          v-if="failed"
          read-failure="unavailable"
          :description="APP_MESSAGES.restoreFailure"
          announce
          @action="emit('retry')"
        />
        <template v-else-if="shape">
          <div
            v-if="route.name !== 'settings'"
            class="session-route__tools"
            aria-hidden="true"
          >
            <span />
            <span />
            <template v-if="route.name === 'orders'">
              <span />
              <span />
            </template>
          </div>
          <span
            v-if="route.name === 'users'"
            class="session-route__search"
            aria-hidden="true"
          />
          <OperationsSkeleton label="Проверяем доступ" v-bind="shape" />
        </template>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { readOrdersIntent } from "../modules/orders/orders-navigation";
import OperationsPageHeader from "../shared/ui/operations/OperationsPageHeader.vue";
import OperationsScreenState from "../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../shared/ui/operations/OperationsSkeleton.constants";
import { APP_MESSAGES } from "./App.constants";

defineProps<{ failed: boolean }>();
const emit = defineEmits<{ retry: [] }>();
const route = useRoute();

const shape = computed(() => {
  if (route.name === "orders") {
    const intent = readOrdersIntent(route.query);

    if (intent.kind === "valid" && intent.orderId !== null) {
      return SKELETON_SHAPES.card;
    }
  }

  return route.meta.skeleton;
});
</script>

<style scoped>
.session-route {
  min-height: 100dvh;
  background: var(--color-surface);
}
.session-route__page {
  width: 100%;
  padding: 24px;
}
.session-route__page--users,
.session-route__page--settings {
  max-width: 720px;
  margin-inline: auto;
}
.session-route__page--settings {
  max-width: 560px;
}
.session-route__page--catalog,
.session-route__page--availability {
  max-width: 1008px;
}
.session-route__body {
  display: grid;
  gap: 16px;
  padding-top: 24px;
}
.session-route__tools {
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 36px;
}
.session-route__tools span,
.session-route__search {
  height: 32px;
  border-radius: var(--radius-control);
  background: var(--color-border);
}
.session-route__tools span {
  width: 70px;
}
.session-route__tools span:nth-child(2) {
  width: 98px;
}
@media (min-width: 768px) {
  /* До проверки роли резервируем место боковой навигации. */
  .session-route--workspace {
    border-inline-start: 220px solid var(--color-background);
  }
}
@media (max-width: 767px) {
  .session-route,
  .session-route__page {
    background: var(--color-background);
  }
  .session-route__page {
    max-width: none;
    padding: 0;
  }
  .session-route__body {
    padding: 16px;
  }
}
</style>
