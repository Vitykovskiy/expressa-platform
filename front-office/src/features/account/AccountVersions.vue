<template>
  <section class="account-versions" aria-labelledby="account-versions-title">
    <h3 id="account-versions-title">Версии</h3>
    <dl>
      <div>
        <dt>Приложение</dt>
        <dd>{{ appVersion }}</dd>
      </div>
      <div>
        <dt>Сервер</dt>
        <dd role="status">{{ serverVersion }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { inject, ref, watch } from "vue";
import { apiClientKey } from "@/shared/api/client";
import { readServerVersion } from "@/shared/api/public-version.api";

const props = defineProps<{ active: boolean; accountId: string | null }>();
const apiClient = inject(apiClientKey);
const appVersion = import.meta.env.APP_VERSION;
const serverVersion = ref("Недоступна");

watch(
  [() => props.active, () => props.accountId],
  async ([active, accountId], _previous, onCleanup) => {
    serverVersion.value = "Недоступна";

    if (!active || accountId === null || apiClient === undefined) {
      return;
    }

    const request = new AbortController();

    onCleanup(() => request.abort());
    serverVersion.value = "Загрузка…";

    let version = "Недоступна";

    try {
      version = await readServerVersion(apiClient, request.signal);
    } catch {
      // При следующем открытии версия запрашивается заново.
    }

    if (!request.signal.aborted) {
      serverVersion.value = version;
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.account-versions {
  margin-top: var(--customer-space-6);
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-xs);
  line-height: var(--customer-line-height-label);
}
.account-versions h3,
.account-versions dl,
.account-versions dd {
  margin: 0;
}
.account-versions h3 {
  font-size: inherit;
  font-weight: var(--customer-font-weight-bold);
}
.account-versions dl {
  margin-top: var(--customer-space-2);
}
.account-versions dl div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  column-gap: var(--customer-space-4);
}
.account-versions dd {
  max-width: 100%;
  overflow-wrap: anywhere;
}
</style>
