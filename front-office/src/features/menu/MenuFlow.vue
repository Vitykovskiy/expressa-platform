<template>
  <menu-root-screen
    v-if="screen.id === 'root'"
    :categories="menu.categories"
    @select-category="openCategory"
  />
  <template v-else-if="screen.id === 'category'">
    <menu-group-screen
      :key="selectedCategory?.id"
      ref="categoryScreen"
      :category="selectedCategory"
      @return-to-menu="openRoot"
      @select-product="openProduct(selectedCategory?.id, $event)"
    />
  </template>
  <template v-else>
    <product-detail-screen
      v-if="selectedCategory && selectedProduct"
      :category="selectedCategory"
      :product="selectedProduct"
      :submit-pending="isAdding"
      @back="returnToCategory"
      @submit="addConfigured"
    />
  </template>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { maximumCartPositionQuantity } from "@/entities/customer/model/cart.store.constants";
import { useCartStore } from "@/entities/customer/model/cart.store";
import type { ConfiguredCartItemDraft } from "@/entities/customer/model/customer.types";
import { useCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import {
  addCartFailedMessage,
  addPendingPaintLimitMs,
} from "./MenuFlow.constants";
import MenuGroupScreen from "./MenuGroupScreen.vue";
import type { MenuGroupScrollHandle } from "./MenuGroupScreen.types";
import MenuRootScreen from "./MenuRootScreen.vue";
import ProductDetailScreen from "./ProductDetailScreen.vue";
import type {
  MenuFlowEmits,
  MenuFlowProps,
  MenuFlowScreen,
} from "./MenuFlow.types";

const props = defineProps<MenuFlowProps>();
const emit = defineEmits<MenuFlowEmits>();
const cartStore = useCartStore();
const { notify } = useCustomerNotifications();
const screen = ref<MenuFlowScreen>({ id: "root" });
const categoryScreen = useTemplateRef<MenuGroupScrollHandle>("categoryScreen");
let categoryScrollTop = 0;
const isAdding = ref(false);
let active = true;
let lastConsumedMenuShellCommandId = 0;

watch(screen, (value) => emit("menuScreenChange", cloneScreen(value)), {
  immediate: true,
});
watch(
  () => props.menuShellCommand,
  (command) => consumeMenuShellCommand(command),
);
onMounted(() => {
  const state = history.state as { menuFlowScreen?: unknown } | null;
  const restoredScreen = getValidHistoryScreen(state?.menuFlowScreen);

  if (restoredScreen !== undefined) {
    screen.value = restoredScreen;
  }

  history.replaceState(
    { ...history.state, menuFlowScreen: cloneScreen(screen.value) },
    "",
  );
  window.addEventListener("popstate", restoreHistoryScreen);
  consumeMenuShellCommand(props.menuShellCommand);
});
onBeforeUnmount(() => {
  active = false;
  window.removeEventListener("popstate", restoreHistoryScreen);
});
const selectedCategory = computed(() => {
  const currentScreen = screen.value;

  if (currentScreen.id === "root") {
    return undefined;
  }

  return props.menu.categories.find(
    (category) => category.id === currentScreen.categoryId,
  );
});
const selectedProduct = computed(() => {
  const currentScreen = screen.value;

  if (currentScreen.id !== "product") {
    return undefined;
  }

  return selectedCategory.value?.products.find(
    (product) => product.id === currentScreen.productId,
  );
});

function openCategory(categoryId: string): void {
  const focusedElement = getFocusedElement();

  categoryScrollTop = 0;
  screen.value = { id: "category", categoryId };
  history.pushState(
    { ...history.state, menuFlowScreen: cloneScreen(screen.value) },
    "",
  );
  focusHeadingAfterRemovedControl(
    focusedElement,
    focusedElement?.classList.contains("menu-root__category-card") ?? false,
  );
}

function consumeMenuShellCommand(
  command: MenuFlowProps["menuShellCommand"],
): void {
  if (!isMenuShellCommand(command)) {
    return;
  }

  if (command.requestId <= lastConsumedMenuShellCommandId) {
    return;
  }

  lastConsumedMenuShellCommandId = command.requestId;
  if (command.target.id === "root") {
    if (screen.value.id !== "root") {
      openRoot();
    }

    emit("menuShellCommandAck", command.requestId);

    return;
  }

  const categoryId = command.target.categoryId;

  if (
    props.menu.categories.some((category) => category.id === categoryId) &&
    !(screen.value.id === "category" && screen.value.categoryId === categoryId)
  ) {
    openCategory(categoryId);
  }

  emit("menuShellCommandAck", command.requestId);
}

function isMenuShellCommand(
  value: MenuFlowProps["menuShellCommand"],
): value is NonNullable<MenuFlowProps["menuShellCommand"]> {
  if (
    typeof value !== "object" ||
    value === null ||
    !Number.isSafeInteger(value.requestId) ||
    value.requestId <= 0 ||
    typeof value.target !== "object" ||
    value.target === null
  ) {
    return false;
  }

  return (
    value.target.id === "root" ||
    (value.target.id === "category" &&
      typeof value.target.categoryId === "string")
  );
}

function openRoot(): void {
  if (screen.value.id === "root") {
    return;
  }

  const focusedElement = getFocusedElement();

  screen.value = { id: "root" };
  history.pushState(
    { ...history.state, menuFlowScreen: cloneScreen(screen.value) },
    "",
  );
  focusHeadingAfterRemovedControl(
    focusedElement,
    focusedElement?.classList.contains("customer-shell__desktop-back") ?? false,
  );
}

function openProduct(categoryId: string | undefined, productId: string): void {
  const category = props.menu.categories.find((item) => item.id === categoryId);

  if (
    !category?.products.some(
      (product) => product.id === productId && product.isAvailable,
    )
  ) {
    return;
  }

  const openedFromCategory =
    screen.value.id === "category" && screen.value.categoryId === category.id;

  categoryScrollTop = categoryScreen.value?.getScrollTop() ?? 0;
  screen.value = {
    id: "product",
    categoryId: category.id,
    productId,
  };
  history.pushState(
    {
      ...history.state,
      menuFlowScreen: cloneScreen(screen.value),
      menuFlowProductParent: openedFromCategory ? category.id : null,
    },
    "",
  );
}

function returnToCategory(forceFocus = false): void {
  if (screen.value.id !== "product") {
    return;
  }

  const focusedElement = getFocusedElement();
  const categoryId = screen.value.categoryId;
  const historyState = history.state as {
    menuFlowProductParent?: unknown;
  } | null;

  screen.value = { id: "category", categoryId };

  if (historyState?.menuFlowProductParent === categoryId) {
    history.back();
  } else {
    history.replaceState(
      { ...history.state, menuFlowScreen: cloneScreen(screen.value) },
      "",
    );
  }

  focusHeadingAfterRemovedControl(focusedElement, forceFocus);
  restoreCategoryScroll();
}

function restoreHistoryScreen(event: PopStateEvent): void {
  const state: unknown = event.state;

  if (
    typeof state !== "object" ||
    state === null ||
    !("menuFlowScreen" in state)
  ) {
    return;
  }

  const nextScreen = getValidHistoryScreen(state.menuFlowScreen);
  const previousScreen = screen.value;
  const focusedElement = getFocusedElement();

  screen.value = nextScreen ?? { id: "root" };
  focusHeadingAfterRemovedControl(focusedElement);
  if (
    previousScreen.id === "product" &&
    screen.value.id === "category" &&
    previousScreen.categoryId === screen.value.categoryId
  ) {
    restoreCategoryScroll();
  }
}

function restoreCategoryScroll(): void {
  void nextTick(() =>
    categoryScreen.value?.restoreScrollTop(categoryScrollTop),
  );
}

function getFocusedElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
}

function focusHeadingAfterRemovedControl(
  focusedElement: HTMLElement | null,
  force = false,
): void {
  void nextTick(() => {
    if (!force && focusedElement?.isConnected) {
      return;
    }

    const currentScreen = screen.value;
    let headingId: string | undefined;

    if (currentScreen.id === "root") {
      headingId = "menu-root-title";
    } else if (currentScreen.id === "category") {
      headingId = `menu-group-${currentScreen.categoryId}`;
    }

    if (headingId) {
      document.getElementById(headingId)?.focus({ preventScroll: true });
    }
  });
}

function cloneScreen(value: MenuFlowScreen): MenuFlowScreen {
  if (value.id === "root") {
    return { id: "root" };
  }

  if (value.id === "category") {
    return { id: "category", categoryId: value.categoryId };
  }

  return {
    id: "product",
    categoryId: value.categoryId,
    productId: value.productId,
  };
}

function getValidHistoryScreen(value: unknown): MenuFlowScreen | undefined {
  if (typeof value !== "object" || value === null || !("id" in value)) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;

  if (candidate.id === "root") {
    return { id: "root" };
  }

  if (
    candidate.id === "category" &&
    typeof candidate.categoryId === "string" &&
    props.menu.categories.some(
      (category) => category.id === candidate.categoryId,
    )
  ) {
    return { id: "category", categoryId: candidate.categoryId };
  }

  if (
    candidate.id === "product" &&
    typeof candidate.categoryId === "string" &&
    typeof candidate.productId === "string"
  ) {
    const category = props.menu.categories.find(
      (item) => item.id === candidate.categoryId,
    );

    if (
      category?.products.some((product) => product.id === candidate.productId)
    ) {
      return {
        id: "product",
        categoryId: candidate.categoryId,
        productId: candidate.productId,
      };
    }

    if (category) {
      return { id: "category", categoryId: candidate.categoryId };
    }

    return undefined;
  }

  return undefined;
}

async function addConfigured(item: ConfiguredCartItemDraft): Promise<void> {
  const origin = screen.value;

  if (origin.id !== "product" || isAdding.value) {
    return;
  }

  const originUrl = window.location.href;

  isAdding.value = true;

  if (!document.hidden) {
    await waitForPendingPaint();
  }

  isAdding.value = false;
  if (
    !active ||
    screen.value !== origin ||
    window.location.href !== originUrl
  ) {
    return;
  }

  try {
    if (!cartStore.addConfigured(item)) {
      notify(
        `В одной позиции может быть не больше ${maximumCartPositionQuantity} штук.`,
      );

      return;
    }
  } catch {
    notify(addCartFailedMessage);

    return;
  }

  returnToCategory(true);
}

function waitForPendingPaint(): Promise<void> {
  return new Promise((resolve) => {
    // В PWA отрисовка может приостановиться до перехода.
    const timeout = window.setTimeout(finish, addPendingPaintLimitMs);
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(finish);
    });

    function finish(): void {
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
      resolve();
    }
  });
}
</script>
