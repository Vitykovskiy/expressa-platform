import { defineStore } from "pinia";
import { onScopeDispose, readonly, shallowRef } from "vue";
import { readCatalog, writeCatalog } from "./catalog.api";
import type {
  CatalogMutation,
  CatalogContext,
  CatalogData,
} from "./catalog.types";

const useCatalogState = defineStore("catalog", () => {
  const data = shallowRef<CatalogData | null>(null);
  const loading = shallowRef(false);
  const readRevision = shallowRef(0);
  const stale = shallowRef(false);
  const error = shallowRef<string | null>(null);
  const sessionExpired = shallowRef(false);
  const saving = shallowRef(false);
  const revision = shallowRef(0);
  let active = false;
  let context: CatalogContext | null = null;
  let readController: AbortController | null = null;
  let writeController: AbortController | null = null;

  function clear() {
    active = false;
    context = null;
    readController?.abort();
    writeController?.abort();
    readController = null;
    writeController = null;
    data.value = null;
    saving.value = false;
    loading.value = false;
    stale.value = false;
    error.value = null;
    sessionExpired.value = false;
    revision.value = 0;
  }

  async function activate(next: CatalogContext) {
    if (
      context?.identityId !== next.identityId ||
      context.accessToken !== next.accessToken
    ) {
      clear();
      context = next;
    }

    active = true;

    if ((data.value === null || stale.value) && !saving.value) {
      await load();
    }
  }

  function deactivate() {
    active = false;
    readController?.abort();
    readController = null;
    loading.value = false;
  }

  async function load() {
    const launchContext = context;

    if (launchContext === null || !active) {
      return;
    }

    if (readController !== null || writeController !== null) {
      return;
    }

    const controller = new AbortController();

    readController = controller;
    loading.value = true;
    const outcome = await readCatalog(
      launchContext.accessToken,
      controller.signal,
    );

    // Отмена чтения или смена сеанса отзывает и данные, и ошибку прежнего запроса.
    if (context !== launchContext || readController !== controller) {
      return;
    }

    readController = null;
    loading.value = false;

    if (outcome.kind === "session-expired") {
      clear();
      sessionExpired.value = true;

      return;
    }

    if (outcome.kind === "loaded") {
      data.value = outcome.data;
      readRevision.value += 1;
      stale.value = false;
      error.value = null;

      return;
    }

    if (outcome.kind !== "cancelled") {
      stale.value = data.value !== null;
      error.value = "Не удалось прочитать меню.";
    }
  }

  async function execute(submittedCommand: CatalogMutation) {
    const launchContext = context;

    if (launchContext === null || !active || saving.value) {
      return { kind: "blocked" } as const;
    }

    const previous = data.value;

    if (loading.value || stale.value || !previous) {
      return { kind: "blocked" } as const;
    }

    if (submittedCommand.action === "reorder-categories") {
      const positions = new Map(
        submittedCommand.categoryIds.map((id, index) => [id, index]),
      );

      if (
        positions.size !== previous.categories.length ||
        positions.size !== submittedCommand.categoryIds.length ||
        previous.categories.some(({ id }) => !positions.has(id))
      ) {
        return { kind: "blocked" } as const;
      }

      data.value = {
        ...previous,
        categories: previous.categories.map((category) => ({
          ...category,
          sortOrder: positions.get(category.id) ?? category.sortOrder,
        })),
      };
    }

    const controller = new AbortController();

    writeController = controller;
    saving.value = true;
    const outcome = await writeCatalog(
      launchContext.accessToken,
      submittedCommand,
      controller.signal,
    );

    if (context !== launchContext || writeController !== controller) {
      return { kind: "cancelled" } as const;
    }

    writeController = null;
    saving.value = false;

    if (outcome.kind === "session-expired") {
      clear();
      sessionExpired.value = true;

      return outcome;
    }

    if (outcome.kind === "confirmed") {
      // Доступность устаревает сразу после записи, даже если перечитывание меню не удастся.
      revision.value += 1;
      stale.value = true;
      void load();
    } else if (submittedCommand.action === "reorder-categories") {
      // После обрыва связи запись могла дойти до сервера. Повторяем только чтение.
      data.value = previous;
      stale.value = true;
      void load();
    }

    return outcome;
  }

  onScopeDispose(clear);

  return {
    data,
    loading,
    readRevision,
    stale,
    error,
    sessionExpired,
    saving,
    revision,
    activate,
    deactivate,
    clear,
    load,
    execute,
  };
});

export function useCatalogStore() {
  return readonly(useCatalogState());
}
