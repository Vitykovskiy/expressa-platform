<template>
  <AppLayout
    ref="layout"
    :administrator="administrator"
    :section="section"
    :navigation="navigation"
    :staff-name="props.session.identity.name"
    @show-account="showAccount"
  >
    <OperationsModal
      :open="accountDialog !== null"
      :title="accountDialogTitle"
      :layout="accountDialog === 'logout' ? 'confirmation' : 'form'"
      bottom-sheet
      @close="closeAccount"
    >
      <template v-if="accountDialog === 'settings'" #header="{ titleId }">
        <div class="account-settings__header">
          <h2 :id="titleId">{{ accountDialogTitle }}</h2>
          <button
            type="button"
            class="account-settings__close"
            aria-label="Закрыть настройки аккаунта"
            @click="closeAccount"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </template>
      <OrderNotificationsToggle v-if="accountDialog === 'settings'" />
      <template #actions>
        <template v-if="accountDialog === 'logout'">
          <OperationsButton
            label="Отмена"
            kind="ghost"
            compact
            @click="showAccount"
          />
          <OperationsButton
            label="Выйти"
            kind="destructive"
            compact
            @click="confirmLogout"
          />
        </template>
        <template v-else-if="accountDialog === 'settings'">
          <OperationsButton
            class="account-settings__logout"
            label="Выйти из аккаунта"
            kind="secondary"
            @click="requestLogout"
          />
          <p v-if="showAppVersion" class="account-settings__version">
            Версия приложения {{ appVersion }}
          </p>
        </template>
      </template>
    </OperationsModal>
    <OperationsModal
      :open="notifications.firstEntryPrompt"
      title="Включить уведомления о заказах?"
      layout="confirmation"
      bottom-sheet
      @close="notifications.dismissFirstEntryPrompt"
    >
      <template #actions>
        <OperationsButton
          label="Позже"
          kind="ghost"
          compact
          @click="notifications.dismissFirstEntryPrompt"
        />
        <OperationsButton
          label="Включить"
          compact
          @click="notifications.enableFromFirstEntry"
        />
      </template>
    </OperationsModal>
    <CustomerModerationPanel
      v-if="customerPanel && administrator"
      :key="customerPanel.customerId"
      ref="moderationPanel"
      :customer-id="customerPanel.customerId"
      v-bind="{ accessToken: props.session.accessToken }"
      :notice-scope="section === 'orders' ? 'orders' : 'users'"
      @close="closeCustomer"
      @status-read="users.reconcileCustomerStatus"
      @session-expired="emit('sessionExpired')"
    />
    <div ref="content" class="staff-content" tabindex="-1">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="CatalogPage" :max="1">
          <component
            :is="Component"
            v-if="!routeRefusal"
            v-bind="pageProps"
            v-on="pageEvents"
          />
        </KeepAlive>
      </RouterView>
      <section v-if="routeRefusal" class="route-refusal">
        <OperationsPageHeader class="route-refusal__header" :title="title" />
        <OperationsScreenState
          title="Нет доступа"
          :description="routeRefusal"
          action-label="К заказам"
          :action-to="ordersLocation"
          access-denied
        />
      </section>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { RouterView, useRoute, useRouter } from "vue-router";
import OrderNotificationsToggle from "../modules/notifications/components/OrderNotificationsToggle.vue";
import { useNotificationsStore } from "../modules/notifications/notifications.store";
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import AppLayout from "../layouts/AppLayout.vue";
import { ADMIN_APP_NAME } from "../shared/app-name.constants";
import { formatAppDocumentTitle } from "../shared/app-document-title";
import OperationsScreenState from "../shared/ui/operations/OperationsScreenState.vue";
import OperationsPageHeader from "../shared/ui/operations/OperationsPageHeader.vue";
import OperationsButton from "../shared/ui/operations/OperationsButton.vue";
import OperationsModal from "../shared/ui/operations/OperationsModal.vue";
import { APP_NAVIGATION } from "../layouts/AppNavigation.constants";
import { useCatalogStore } from "../modules/catalog/catalog.store";
import { useSettingsStore } from "../modules/settings/settings.store";
import CustomerModerationPanel from "../modules/users/components/CustomerModerationPanel.vue";
import { useUsersStore } from "../modules/users/users.store";
import type { AppSection } from "../shared/navigation.types";
import type { AppLayoutHandle } from "../layouts/AppLayout.types";
import type {
  AppContentProps,
  AppContentEmits,
  CustomerPanelOpening,
} from "./AppContent.types";

const props = defineProps<AppContentProps>();
const emit = defineEmits<AppContentEmits>();

const route = useRoute();
const router = useRouter();
const catalog = useCatalogStore();
const settings = useSettingsStore();
const users = useUsersStore();
const notifications = useNotificationsStore();
const layout = useTemplateRef<AppLayoutHandle>("layout");
const content = useTemplateRef<globalThis.HTMLDivElement>("content");
const moderationPanel = useTemplateRef("moderationPanel");

const appVersion = import.meta.env.APP_VERSION;
const showAppVersion = import.meta.env.VITE_APP_ENV !== "production";
const accountDialog = shallowRef<"settings" | "logout" | null>(null);
const customerPanel = shallowRef<CustomerPanelOpening | null>(null);
let accountTrigger: globalThis.HTMLButtonElement | null = null;

const accountDialogTitle = computed(() =>
  accountDialog.value === "logout"
    ? "Выйти из аккаунта?"
    : "Настройки аккаунта",
);
const administrator = computed(
  () => props.session.identity.employee.role === "administrator",
);
const section = computed(() => route.name as AppSection);
const context = computed(() => ({
  identityId: props.session.identity.id,
  accessToken: props.session.accessToken,
}));
const title = computed(() => route.meta.title ?? ADMIN_APP_NAME);
const routeRefusal = computed(() =>
  route.meta.administratorOnly && !administrator.value
    ? "Раздел доступен только администратору."
    : null,
);
const ordersLocation = computed(() => ({
  name: "orders",
  query: route.query,
  hash: route.hash,
}));

const navigation = computed(() =>
  APP_NAVIGATION.flatMap((item) => {
    const meta = router.resolve({ name: item.section }).meta;

    if (meta.administratorOnly && !administrator.value) {
      return [];
    }

    return [
      {
        ...item,
        label: meta.title ?? ADMIN_APP_NAME,
        to: {
          name: item.section,
          query: route.query,
          hash: route.hash,
        },
      },
    ];
  }),
);

// Здесь только подготавливаются данные страницы; компонент выбирает совпавшая запись маршрута.
const pageProps = computed(() => {
  const byName = {
    orders: {
      context: context.value,
      query: route.query,
      canOpenCustomer: administrator.value,
    },
    availability: { context: context.value },
    catalog: { context: context.value },
    users: { session: props.session },
    settings: {},
  } satisfies Record<AppSection, object>;

  return byName[section.value];
});
const pageEvents = computed(() => {
  if (section.value === "orders" || section.value === "users") {
    return {
      sessionExpired: () => emit("sessionExpired"),
      openCustomer,
    };
  }

  return {};
});

function openCustomer(
  customerId: string,
  trigger: globalThis.HTMLButtonElement,
) {
  if (administrator.value && customerPanel.value === null) {
    customerPanel.value = { customerId, trigger };
  }
}

async function closeCustomer() {
  const trigger = customerPanel.value?.trigger;

  customerPanel.value = null;
  await nextTick();
  trigger?.focus({ preventScroll: true });

  if (
    trigger === undefined ||
    trigger.ownerDocument.activeElement !== trigger
  ) {
    content.value?.focus({ preventScroll: true });
  }
}

function showAccount(event: MouseEvent) {
  if (
    accountDialog.value === null &&
    event.currentTarget instanceof globalThis.HTMLButtonElement
  ) {
    accountTrigger = event.currentTarget;
  }

  accountDialog.value = "settings";

  notifications.show();
}

function closeAccount() {
  const trigger = accountTrigger;

  accountTrigger = null;
  accountDialog.value = null;
  notifications.close();
  void nextTick(() => layout.value?.focusAccountTrigger(trigger));
}

function requestLogout() {
  notifications.close();
  accountDialog.value = "logout";
}

function confirmLogout() {
  closeAccount();
  emit("logout");
}

async function activateSection() {
  const selected = section.value;

  activateSectionOwners();
  globalThis.document.title = formatAppDocumentTitle(route.meta.title);
  await focusSectionAfterRender(selected);
}

function activateSectionOwners() {
  // Деактивация прекращает обычные чтения; исход отправленной команды остаётся у хранилища.
  settings.deactivate();
  catalog.deactivate();

  if (section.value === "catalog" && administrator.value) {
    void catalog.activate(context.value);
  }

  notifications.activate(context.value);

  if (section.value === "settings" && administrator.value) {
    void settings.activate(context.value);
  }
}

async function focusSectionAfterRender(selected: typeof route.name) {
  await nextTick();

  if (section.value !== selected) {
    return;
  }

  // Заказы и доступность сами фокусируют заголовок после монтирования.
  if (selected === "orders" || selected === "availability") {
    return;
  }

  content.value?.focus();
}

const removeModerationGuard = router.beforeResolve(
  () => !moderationPanel.value?.saving,
);

watch([section, () => props.session], activateSection, { immediate: true });
watch(
  [() => route.fullPath, () => props.session],
  () => {
    customerPanel.value = null;
  },
  { flush: "sync" },
);
onMounted(() => {
  void notifications.offerOnFirstEntry();
});
onScopeDispose(() => {
  removeModerationGuard();
  settings.deactivate();
  catalog.deactivate();
});
</script>

<style scoped>
.account-settings__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.account-settings__header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 28px;
}
.account-settings__close {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  color: var(--color-foreground-muted);
  background: transparent;
  cursor: pointer;
}
.account-settings__close:hover {
  background: var(--color-background);
}
.account-settings__close:focus-visible {
  outline: 2px solid var(--color-primary);
}
.account-settings__logout {
  width: 100%;
}
.account-settings__version {
  width: 100%;
  margin: 0;
  color: var(--color-foreground-muted);
  font-size: 12px;
  line-height: 16px;
  text-align: center;
}
.staff-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  outline: none;
  background: var(--color-surface);
}
.route-refusal {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 24px;
  font-size: 14px;
  line-height: 20px;
}
.route-refusal__header {
  align-self: stretch;
}
@media (max-width: 767px) {
  .route-refusal {
    padding: 0 16px 16px;
  }
  .route-refusal__header {
    margin-inline: -16px;
  }
  .staff-content {
    height: calc(100dvh - 60px);
  }
}
</style>
