<template>
  <VApp>
    <main
      v-if="!bootstrapState.ready"
      class="session-boundary"
      aria-busy="true"
    >
      <UiProgress
        kind="circular"
        label="Загрузка"
        color="surface"
        indeterminate
      />
    </main>
    <CustomerShell
      v-else
      ref="customerShell"
      :active-destination="activeDestination"
      :active-orders-count="activeOrdersCount"
      :cart-count="cartStore.itemCount"
      :categories="menuStore.menu?.categories ?? []"
      :is-authenticated="accountRegistered"
      :is-logout-pending="logoutPending"
      :selected-category-id="selectedCategoryId"
      @navigate="navigate"
      @select-category="selectCategory"
      @open-account="openAccount"
      @sign-out="logout"
    >
      <RouterView
        v-slot="{ Component, route: routedRoute }"
        :route="backgroundRoute ?? undefined"
      >
        <component
          :is="Component"
          v-if="routedRoute.path === appRoute.home"
          :menu-shell-command="pendingMenuShellCommand"
          :menu-screen="observedMenuScreen"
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
      @feedback="showAccountFeedback"
      @sign-out="logout"
    >
      <template #notification>
        <div ref="accountNotificationTarget" />
      </template>
    </AccountSettingsDialog>
    <AuthDialog
      :open="authDialogOpen"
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
      v-if="currentNotice"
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
  onMounted,
  provide,
  reactive,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { VApp } from "vuetify/components";
import { RouterView, useRoute, useRouter } from "vue-router";

import UiNotification from "@/shared/ui/customer/notification/UiNotification.vue";
import { useCustomerViewport } from "./useCustomerViewport";
import { useActiveOrderCount } from "./useActiveOrderCount";
import { provideCustomerNotifications } from "@/shared/ui/customer/notification/useCustomerNotifications";
import UiProgress from "@/shared/ui/customer/progress/UiProgress.vue";
import AuthDialog from "@/features/auth/AuthDialog.vue";
import AccountSettingsDialog from "@/features/account/AccountSettingsDialog.vue";
import { configureOrderNotificationsDependencies } from "@/entities/customer/model/order-notifications.store.dependencies";
import { useOrderNotificationsStore } from "@/entities/customer/model/order-notifications.store";
import { getSafeAuthReturnTo } from "@/shared/lib/auth-return";
import { apiClientKey } from "@/shared/api/client";
import { getCustomerErrorMessage } from "@/shared/api/customer-error-message";
import { useCartStore } from "@/entities/customer/model/cart.store";
import { useCheckoutStore } from "@/features/checkout/checkout.store";
import { useMenuStore } from "@/entities/customer/model/menu.store";
import CustomerShell from "@/widgets/customer-shell/CustomerShell.vue";
import type {
  AccountNavigationHandle,
  ShellNavigationDestination,
} from "@/widgets/customer-shell/ShellNavigation.types";
import type {
  MenuFlowScreen,
  MenuShellCommand,
  MenuShellTarget,
} from "@/features/menu/MenuFlow.types";

import { appRoute, profileAuthOriginKey } from "./App.constants";
import { routePaths } from "@/shared/config/customer-routes.constants";
import { customerRegistrationKey } from "@/features/auth/customer-registration.context.constants";
import { createCustomerRegistrationApi } from "@/shared/api/customer-registration.api";
import type { AppBootstrapState } from "./App.types";
import { useSessionStore } from "@/entities/customer/model/session.store";

const cartStore = useCartStore();
const checkout = useCheckoutStore();
const menuStore = useMenuStore();
const sessionStore = useSessionStore();
const notificationStore = useOrderNotificationsStore();
const apiClient = inject(apiClientKey);

if (apiClient !== undefined) {
  const completeRegistration = createCustomerRegistrationApi(apiClient);

  provide(customerRegistrationKey, {
    accountId: computed(() => sessionStore.currentUser?.id ?? null),
    generation: computed(() => sessionStore.generation),
    phone: computed(() => sessionStore.currentUser?.phoneE164 ?? ""),
    pending: computed(() => sessionStore.registrationPending),
    complete: (name) =>
      sessionStore.completeRegistration(name, completeRegistration),
    captureOperation: () => {
      const generation = sessionStore.generation;
      const accountId = sessionStore.currentUser?.id ?? null;
      const accessToken = sessionStore.accessToken;

      return () =>
        sessionStore.ownsProtectedRead(generation, accountId) &&
        sessionStore.accessToken === accessToken;
    },
  });
}

const route = useRoute();
const router = useRouter();
const activeOrdersCount = useActiveOrderCount();
const bootstrapState = reactive<AppBootstrapState>({ ready: false });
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
let nextMenuShellCommandId = 0;
const activeDestination = computed<ShellNavigationDestination>(() => {
  if (route.path === "/cart") {
    return "cart";
  }

  if (
    route.path === routePaths.authPhone ||
    route.path === routePaths.authCode ||
    route.path === routePaths.authName
  ) {
    const path = getInternalAuthReturnPath(route.query.returnTo);

    if (path !== undefined) {
      if (path === "/cart") {
        return "cart";
      }

      if (path === "/orders" || path.startsWith("/orders/")) {
        return "orders";
      }
    }

    return "auth";
  }

  if (route.path === "/orders" || route.path.startsWith("/orders/")) {
    return "orders";
  }

  return "menu";
});
const accountLabel = computed(
  () => sessionStore.currentUser?.phoneE164 ?? sessionStore.phone ?? "",
);
const selectedCategoryId = computed(() => {
  if (route.path !== appRoute.home || observedMenuScreen.value.id === "root") {
    return undefined;
  }

  return observedMenuScreen.value.categoryId;
});

watch(
  () => route.path,
  (path) => {
    dismissNotice();
    if ((backgroundRoute.value?.path ?? path) !== appRoute.home) {
      pendingMenuShellCommand.value = null;
      observedMenuScreen.value = { id: "root" };
    }
  },
);

watch(
  () => sessionStore.status,
  async (status) => {
    if (
      !bootstrapState.ready ||
      status !== "anonymous" ||
      !route.meta.requiresCustomer
    ) {
      return;
    }

    const returnTo =
      route.path === routePaths.authName
        ? getSafeAuthReturnTo(route.query.returnTo)
        : route.fullPath;

    await router.replace({
      path: routePaths.authPhone,
      query: returnTo === undefined ? {} : { returnTo },
    });
  },
);

onMounted(async () => {
  if (apiClient !== undefined) {
    configureOrderNotificationsDependencies(apiClient, (read) =>
      sessionStore.readProtected(read),
    );
  }

  cartStore.restore();
  await router.isReady();
  if (sessionStore.status === "unknown" && sessionStore.errorMessage === null) {
    await sessionStore.bootstrap();
  }

  if (sessionStore.status === "unknown" && sessionStore.errorMessage !== null) {
    sessionStore.clear();
    await router.replace(appRoute.home);
  }

  // Восстановление сессии может завершиться после начального перехода маршрутизатора.
  await resumeRegistration();
  notificationStore.setSession(
    sessionStore.currentProfile?.id ?? null,
    sessionStore.currentProfile === null ? null : sessionStore.accessToken,
  );
  bootstrapState.ready = true;
});

watch(
  () => sessionStore.currentUser?.id ?? null,
  (accountId, previousAccountId) => {
    if (previousAccountId !== null && previousAccountId !== accountId) {
      checkout.clearAttempt();
    }
  },
);

watch(
  () =>
    [
      sessionStore.currentProfile?.id ?? null,
      sessionStore.currentProfile === null ? null : sessionStore.accessToken,
    ] as const,
  ([accountId, accessToken]) =>
    notificationStore.setSession(accountId, accessToken),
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
    await router.replace(appRoute.home);
  } catch (error) {
    logoutError.value = getCustomerErrorMessage(
      error,
      "Не удалось выйти из аккаунта. Попробуйте ещё раз.",
    );
  } finally {
    logoutPending.value = false;
  }
}

function showAccountFeedback(message: string): void {
  notify(message);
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

function closeAuthDialog(): void {
  if (backgroundRoute.value !== null) {
    router.back();
  }
}

async function navigate(
  destination: ShellNavigationDestination,
): Promise<void> {
  if (destination === "menu") {
    if (route.path === appRoute.home) {
      issueMenuShellCommand({ id: "root" });

      return;
    }

    await router.push(appRoute.home);

    return;
  }

  if (destination === "cart") {
    await router.push("/cart");

    return;
  }

  if (destination === "orders") {
    await router.push("/orders");

    return;
  }

  const returnTo = getAuthReturnTo();

  await router.push({
    path: routePaths.authPhone,
    query: returnTo === undefined ? {} : { returnTo },
  });
}

function selectCategory(categoryId: string): void {
  if (route.path === appRoute.home) {
    issueMenuShellCommand({ id: "category", categoryId });

    return;
  }

  void router.push(appRoute.home).then(() => {
    if (route.path === appRoute.home) {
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
  if (route.path === appRoute.home) {
    observedMenuScreen.value = screen;
  }
}

function handleMenuShellCommandAck(requestId: number): void {
  if (
    route.path === appRoute.home &&
    pendingMenuShellCommand.value?.requestId === requestId
  ) {
    pendingMenuShellCommand.value = null;
  }
}

function getAuthReturnTo(): string | undefined {
  if (
    route.path === routePaths.authPhone ||
    route.path === routePaths.authCode ||
    route.path === routePaths.authName
  ) {
    return undefined;
  }

  return route.fullPath;
}

function getInternalAuthReturnPath(value: unknown): string | undefined {
  return getSafeAuthReturnTo(value);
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

  const returnTo = isAuthDestination
    ? getSafeAuthReturnTo(route.query.returnTo)
    : route.fullPath;

  await router.replace({
    path: routePaths.authName,
    query: returnTo === undefined ? {} : { returnTo },
  });
}
</script>

<style scoped>
.session-boundary {
  display: grid;
  min-height: 100dvh;
  place-items: center;
  padding: var(--customer-space-8);
  color: var(--customer-text);
  background: var(--customer-background);
}
</style>
