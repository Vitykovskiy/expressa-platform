<template>
  <VApp>
    <CustomerShell
      v-if="ready && (rendersHome || startupPhase !== 'visible')"
      ref="customerShell"
      :inert="startupPhase !== 'done'"
      :active-destination="activeDestination"
      :active-orders-count="activeOrdersCount"
      :cart-count="cartStore.itemCount"
      :categories="menuStore.menu?.categories ?? []"
      :is-authenticated="accountRegistered"
      :selected-category-id="selectedCategoryId"
      @navigate="navigate"
      @select-category="selectCategory"
      @open-account="openAccount"
    >
      <RouterView
        v-slot="{ Component, route: routedRoute }"
        :route="backgroundRoute ?? undefined"
      >
        <component
          :is="Component"
          v-if="routedRoute.path === routePaths.home"
          :menu-shell-command="pendingMenuShellCommand"
          @menu-screen-change="handleMenuScreenChange"
          @menu-shell-command-ack="handleMenuShellCommandAck"
        />
        <component :is="Component" v-else />
      </RouterView>
    </CustomerShell>
    <AccountSettingsDialog
      v-model="accountSettingsOpen"
      :style="notificationStyle"
      :account-label="accountLabel"
      :account-id="sessionStore.currentUser?.id ?? null"
      :authenticated="accountRegistered"
      :logout-error="logoutError"
      :logout-pending="logoutPending"
      :return-focus-to="resolveAccountSettingsTrigger"
      @feedback="notify"
      @sign-out="logout"
    >
      <template #notification>
        <div ref="accountNotificationTarget" />
      </template>
    </AccountSettingsDialog>
    <AuthDialog
      :open="startupPhase === 'done' && authDialogOpen"
      :compact="compactAuthDialog"
      :style="notificationStyle"
      @close="closeAuthDialog"
      @after-leave="resolveAccountSettingsTrigger()?.focus()"
    >
      <RouterView v-if="authDialogOpen" />
      <template #notification>
        <div ref="authNotificationTarget" />
      </template>
    </AuthDialog>
    <UiNotification
      v-if="startupPhase === 'done' && currentNotice"
      :key="currentNotice.id"
      :message="currentNotice.message"
      :variant="currentNotice.variant"
      :role="currentNotice.variant === 'error' ? 'alert' : 'status'"
      :teleport-target="notificationTarget"
      @close="dismissNotice"
      @resize="notificationHeight = $event"
    />
  </VApp>
</template>

<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onMounted,
  provide,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { VApp } from "vuetify/components";
import { RouterView, useRoute, useRouter } from "vue-router";

import UiNotification from "@/shared/ui/customer/notification/UiNotification.vue";
import {
  dismissStartupSplash,
  showStartupFailure,
  waitForStartupCycle,
} from "./startup-splash";
import { useAppUpdate } from "./useAppUpdate";
import { useCustomerViewport } from "./useCustomerViewport";
import { useActiveOrderCount } from "./useActiveOrderCount";
import { activeOrderCountRefreshKey } from "@/features/orders/active-order-count.context";
import { provideCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import AuthDialog from "@/features/auth/AuthDialog.vue";
import AccountSettingsDialog from "@/features/account/AccountSettingsDialog.vue";
import { configureOrderNotificationsDependencies } from "@/entities/customer/model/order-notifications.store.dependencies";
import { useOrderNotificationsStore } from "@/entities/customer/model/order-notifications.store";
import {
  getSafeAuthReturnQuery,
  getSafeAuthReturnTo,
} from "@/shared/lib/auth-return";
import { apiClientKey } from "@/shared/api/client";
import { useCartStore } from "@/entities/customer/model/cart.store";
import { useCheckoutStore } from "@/features/checkout/checkout.store";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import CustomerShell from "@/widgets/customer-shell/CustomerShell.vue";
import type {
  AccountNavigationHandle,
  ShellNavigationDestination,
  ShellNavigationTarget,
} from "@/widgets/customer-shell/ShellNavigation.types";
import type {
  MenuFlowScreen,
  MenuShellCommand,
  MenuShellTarget,
} from "@/features/menu/MenuFlow.types";

import { profileAuthOriginKey } from "./App.constants";
import { routePaths } from "@/shared/config/customer-routes.constants";
import {
  customerRegistrationKey,
  customerRegistrationMessages,
} from "@/features/auth/customer-registration.context.constants";
import { createCustomerRegistrationApi } from "@/shared/api/customer-registration.api";
import { useSessionStore } from "@/entities/customer/model/session.store";

const cartStore = useCartStore();
const checkout = useCheckoutStore();
const menuStore = useMenuStore();
const sessionStore = useSessionStore();
const notificationStore = useOrderNotificationsStore();
const apiClient = inject(apiClientKey);
const route = useRoute();
const router = useRouter();

if (apiClient !== undefined) {
  const completeRegistration = createCustomerRegistrationApi(apiClient);

  provide(customerRegistrationKey, {
    accountId: computed(() => sessionStore.currentUser?.id ?? null),
    generation: computed(() => sessionStore.generation),
    phone: computed(() => sessionStore.currentUser?.phoneE164 ?? ""),
    pending: computed(() => sessionStore.registrationPending),
    complete: (name, isLive) =>
      sessionStore.completeRegistration(name, completeRegistration, isLive),
    captureOperation: () => {
      const generation = sessionStore.generation;
      const accountId = sessionStore.currentUser?.id ?? null;

      return () => sessionStore.ownsProtectedRead(generation, accountId);
    },
  });
}

const { count: activeOrdersCount, requestRefresh: refreshActiveOrdersCount } =
  useActiveOrderCount();

provide(activeOrderCountRefreshKey, refreshActiveOrdersCount);
const ready = ref(false);
const startupPhase = ref<"visible" | "leaving" | "done">("visible");
const pendingMenuShellCommand = ref<MenuShellCommand | null>(null);
const observedMenuScreen = ref<MenuFlowScreen>({ id: "root" });
const logoutPending = ref(false);
const accountRegistered = computed(
  () =>
    sessionStore.status === "authenticated" &&
    !sessionStore.needsCustomerRegistration,
);
const backgroundRoute = computed(() => {
  if (!isAuthPath(router.currentRoute.value.path)) {
    return null;
  }

  const origin = getSafeAuthReturnTo(
    router.options.history.state[profileAuthOriginKey],
  );

  if (origin === undefined) {
    return null;
  }

  const resolved = router.resolve(origin);

  return { ...resolved, name: resolved.name ?? undefined };
});
const rendersHome = computed(
  () => (backgroundRoute.value ?? route).path === routePaths.home,
);
const menuSettled = computed(
  () => menuStore.status === "ready" || menuStore.status === "error",
);
const startupCanLeave = computed(
  () => ready.value && (!rendersHome.value || menuSettled.value),
);

watch(startupCanLeave, async (canLeave) => {
  if (!canLeave || startupPhase.value !== "visible") {
    return;
  }

  await waitForStartupCycle();
  if (!startupCanLeave.value || startupPhase.value !== "visible") {
    return;
  }

  startupPhase.value = "leaving";
  await nextTick();
  await dismissStartupSplash();
  startupPhase.value = "done";
});

const authDialogOpen = computed(() => backgroundRoute.value !== null);
const viewportHeight = useCustomerViewport();
const compactAuthDialog = computed(
  () => viewportHeight.value > 0 && viewportHeight.value <= 512,
);
const accountSettingsOpen = ref(false);
const {
  current: currentNotice,
  dismiss: dismissNotice,
  notify,
} = provideCustomerNotifications(
  computed(() => authDialogOpen.value || accountSettingsOpen.value),
);
const notificationHeight = ref(0);
const notificationStyle = computed(() =>
  currentNotice.value !== null && notificationHeight.value > 0
    ? { "--customer-notice-height": `${notificationHeight.value}px` }
    : undefined,
);
const accountNotificationTarget = useTemplateRef<HTMLDivElement>(
  "accountNotificationTarget",
);
const authNotificationTarget = useTemplateRef<HTMLDivElement>(
  "authNotificationTarget",
);
const notificationTarget = computed(() => {
  if (authDialogOpen.value) {
    return authNotificationTarget.value;
  }

  return accountSettingsOpen.value ? accountNotificationTarget.value : null;
});
const customerShell = useTemplateRef<AccountNavigationHandle>("customerShell");
const logoutError = ref<string | null>(null);

useAppUpdate(
  () =>
    startupPhase.value !== "done" ||
    authDialogOpen.value ||
    accountSettingsOpen.value ||
    logoutPending.value ||
    sessionStore.registrationPending ||
    sessionStore.restorePromise !== null ||
    notificationStore.operation !== null ||
    route.path === routePaths.authCode ||
    route.path === routePaths.authName ||
    route.path === routePaths.checkoutPickup ||
    observedMenuScreen.value.id === "product" ||
    pendingMenuShellCommand.value !== null ||
    cartStore.comment !== "" ||
    checkout.submitPromise !== null ||
    checkout.attempt !== null ||
    checkout.status === "reconfirmation-required",
);

let nextMenuShellCommandId = 0;
const activeDestination = computed<ShellNavigationDestination>(() => {
  if (route.path === routePaths.cart) {
    return "cart";
  }

  if (isAuthPath(route.path)) {
    const path = getSafeAuthReturnTo(route.query.returnTo);

    if (path !== undefined) {
      if (path === routePaths.cart) {
        return "cart";
      }

      if (isOrdersPath(path)) {
        return "orders";
      }
    }

    return "auth";
  }

  if (isOrdersPath(route.path)) {
    return "orders";
  }

  return "menu";
});
const accountLabel = computed(() => sessionStore.currentUser?.phoneE164 ?? "");
const notificationAccount = computed(
  () => sessionStore.currentUser?.id ?? null,
);
const selectedCategoryId = computed(() => {
  if (
    route.path !== routePaths.home ||
    observedMenuScreen.value.id === "root"
  ) {
    return undefined;
  }

  return observedMenuScreen.value.categoryId;
});

watch(
  () => route.path,
  (path) => {
    dismissNotice();
    if ((backgroundRoute.value?.path ?? path) !== routePaths.home) {
      pendingMenuShellCommand.value = null;
      observedMenuScreen.value = { id: "root" };
    }
  },
);

watch(
  () => sessionStore.status,
  async (status, previousStatus) => {
    if (
      !ready.value ||
      status !== "anonymous" ||
      !route.meta.requiresCustomer
    ) {
      return;
    }

    const destination = {
      path: routePaths.authPhone,
      query:
        route.path === routePaths.authName
          ? getSafeAuthReturnQuery(route.query.returnTo)
          : { returnTo: route.fullPath },
    };
    const registrationRejected =
      previousStatus === "authenticated" && route.path === routePaths.authName;
    const generation = sessionStore.generation;
    const failure = await router.replace(destination);

    if (!registrationRejected || failure) {
      return;
    }

    const phoneRoute = router.currentRoute.value;

    // Сначала смена маршрута убирает уведомления предыдущего экрана.
    await nextTick();
    if (
      sessionStore.generation === generation &&
      router.currentRoute.value === phoneRoute &&
      phoneRoute.fullPath === router.resolve(destination).fullPath
    ) {
      notify(customerRegistrationMessages.sessionRejected);
    }
  },
);

watch(
  () => menuStore.menu,
  (menu) => {
    if (!menu || !cartStore.items.length) {
      return;
    }

    cartStore.refreshFromMenu(
      menu.categories.flatMap((category) => category.products),
    );
    checkout.resetAfterCartChange();
  },
  { flush: "sync" },
);

onMounted(() => {
  void initializeCustomer().catch(showStartupFailure);
});

async function initializeCustomer(): Promise<void> {
  if (apiClient !== undefined) {
    configureOrderNotificationsDependencies({
      apiClient,
      readProtected: (read) => sessionStore.readProtected(read),
      requireAccessToken: () => sessionStore.requireAccessToken(),
    });
  }

  cartStore.restore();
  await router.isReady();
  if (sessionStore.status === "unknown" && sessionStore.errorMessage === null) {
    await sessionStore.bootstrap();
  }

  if (sessionStore.status === "unknown" && sessionStore.errorMessage !== null) {
    sessionStore.clear();
    await router.replace(routePaths.home);
  }

  // Восстановление сессии может завершиться после начального перехода маршрутизатора.
  await resumeRegistration();
  notificationStore.setSession(notificationAccount.value);
  ready.value = true;
}

watch(
  () => sessionStore.currentUser?.id ?? null,
  (accountId, previousAccountId) => {
    if (previousAccountId !== null && previousAccountId !== accountId) {
      accountSettingsOpen.value = false;
      cartStore.comment = "";
      checkout.clearAttempt();
    }
  },
);

watch(
  notificationAccount,
  (accountId) => {
    notificationStore.setSession(accountId);
  },
  { flush: "sync" },
);

async function logout(): Promise<void> {
  if (logoutPending.value) {
    return;
  }

  logoutPending.value = true;
  logoutError.value = null;
  dismissNotice();
  try {
    await sessionStore.logout();
    checkout.clearAttempt();
    accountSettingsOpen.value = false;
    await router.replace(routePaths.home);
  } catch {
    logoutError.value = "Не удалось выйти из аккаунта. Попробуйте ещё раз.";
  } finally {
    logoutPending.value = false;
  }
}

function openAccount(): void {
  if (accountSettingsOpen.value || isAuthPath(route.path)) {
    return;
  }

  if (accountRegistered.value) {
    accountSettingsOpen.value = true;

    return;
  }

  const origin = router.currentRoute.value.fullPath;

  void router.push({
    path: sessionStore.needsCustomerRegistration
      ? routePaths.authName
      : routePaths.authPhone,
    query: { returnTo: origin },
    state: { [profileAuthOriginKey]: origin },
  });
}

function resolveAccountSettingsTrigger(): HTMLElement | null {
  return customerShell.value?.getAccountTrigger() ?? null;
}

function isAuthPath(path: string): boolean {
  return (
    path === routePaths.authPhone ||
    path === routePaths.authCode ||
    path === routePaths.authName
  );
}

function isOrdersPath(path: string): boolean {
  return path === routePaths.orders || path.startsWith(`${routePaths.orders}/`);
}

function closeAuthDialog(): void {
  if (backgroundRoute.value !== null) {
    router.back();
  }
}

async function navigate(destination: ShellNavigationTarget): Promise<void> {
  if (destination === "menu") {
    if (route.path === routePaths.home) {
      issueMenuShellCommand({ id: "root" });

      return;
    }

    await router.push(routePaths.home);

    return;
  }

  await router.push(routePaths[destination]);
}

function selectCategory(categoryId: string): void {
  if (route.path === routePaths.home) {
    issueMenuShellCommand({ id: "category", categoryId });

    return;
  }

  void router.push(routePaths.home).then(() => {
    if (route.path === routePaths.home) {
      issueMenuShellCommand({ id: "category", categoryId });
    }
  });
}

function issueMenuShellCommand(target: MenuShellTarget): void {
  nextMenuShellCommandId += 1;
  pendingMenuShellCommand.value = {
    requestId: nextMenuShellCommandId,
    target,
  };
}

function handleMenuScreenChange(screen: MenuFlowScreen): void {
  if (route.path === routePaths.home) {
    observedMenuScreen.value = screen;
  }
}

function handleMenuShellCommandAck(requestId: number): void {
  if (
    route.path === routePaths.home &&
    pendingMenuShellCommand.value?.requestId === requestId
  ) {
    pendingMenuShellCommand.value = null;
  }
}

async function resumeRegistration(): Promise<void> {
  if (
    sessionStore.status !== "authenticated" ||
    !sessionStore.needsCustomerRegistration
  ) {
    return;
  }

  if (route.path === routePaths.home || route.path === routePaths.authName) {
    return;
  }

  const isAuthDestination =
    route.path === routePaths.authPhone || route.path === routePaths.authCode;

  if (!isAuthDestination && !route.meta.requiresCustomer) {
    return;
  }

  await router.replace({
    path: routePaths.authName,
    query: isAuthDestination
      ? getSafeAuthReturnQuery(route.query.returnTo)
      : { returnTo: route.fullPath },
  });
}
</script>
