<template>
  <VApp>
    <AppContent
      v-if="staffSession !== null && !isLogin"
      :key="sessionKey"
      :session="staffSession"
      @logout="logout"
      @session-expired="recoverStaffSession"
    />
    <OrderReminderDialog
      v-if="reminderContext && !isLogin"
      :key="'reminders-' + sessionKey"
      :context="reminderContext"
      :online="online"
      :blocked="navigationBusy || domains.notifications.firstEntryPrompt"
      @session-expired="recoverStaffSession"
      @open-order="openReminderOrder"
    />
    <SessionRouteState
      v-if="showRouteState"
      :failed="restorePhase === 'failed'"
      @retry="restoreSession"
    />
    <KeepAlive :max="1">
      <AuthPage
        v-if="!showRouteState && (isLogin || loggingOut)"
        :session-pending="authPending"
      />
    </KeepAlive>
    <SourceToast
      v-if="displayedNotice"
      :key="displayedNotice.id"
      :notice="displayedNotice"
      :visible="foregroundNotice !== null"
      :dialog="notice.activeDialog"
      :timeout="noticeTimeout"
      @dismiss="dismissNotice"
    >
      <template v-if="noticeReturn || selectionVisible" #action="{ noticeId }">
        <RouterLink
          v-if="noticeReturn"
          class="app-toast__action"
          :to="noticeReturn.href"
        >
          {{ noticeReturn.label }}
        </RouterLink>
        <button
          v-else
          type="button"
          class="app-toast__action"
          :disabled="navigationBusy"
          @click="openNotification(noticeId)"
        >
          {{
            notificationIntent?.attention
              ? "К заказам"
              : "Открыть выбранный заказ"
          }}
        </button>
      </template>
    </SourceToast>
  </VApp>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, shallowRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  currentIntentWorker,
  parseNativeOrderIntent,
  parseNativeViewChallenge,
  requestNativeIntent,
} from "../modules/notifications/native-intent";
import type { NativeOrderIntent } from "../modules/notifications/native-intent.types";
import type { NativeIntentBinding } from "./App.types";
import type { LogoutProofSupplier } from "../modules/session/session.types";
import { useSessionStore } from "../modules/session/session.store";
import {
  NOTICE_TIMEOUT_MS,
  ROUTINE_NOTICE_TIMEOUT_MS,
  STAFF_SESSION_EXPIRED_MESSAGE,
} from "../shared/ui/SourceToast/SourceToast.constants";
import { APP_NAVIGATION } from "../layouts/AppNavigation.constants";
import AuthPage from "../modules/auth/AuthPage.vue";
import SourceToast from "../shared/ui/SourceToast/SourceToast.vue";
import { useOperationNoticeStore } from "../shared/ui/SourceToast/operation-notice.store";
import { provideOnlineStatus } from "../shared/ui/operations/useOperationsReadState";
import AppContent from "./AppContent.vue";
import OrderReminderDialog from "../modules/orders/components/OrderReminderDialog.vue";
import SessionRouteState from "./SessionRouteState.vue";
import { resolveLoginReturn } from "./login-navigation";
import { APP_MESSAGES } from "./App.constants";
import { formatAppDocumentTitle } from "../shared/app-document-title";
import { useAppUpdate } from "./useAppUpdate";
import { useApplicationDomains } from "./useApplicationDomains";

const session = useSessionStore();
const notice = useOperationNoticeStore();

const online = provideOnlineStatus();

const route = useRoute();
const router = useRouter();
const restorePhase = shallowRef<"checking" | "settled" | "failed">("checking");
const loggingOut = shallowRef(false);
const isLogin = computed(() => route.name === "login");
const notificationIntent = shallowRef<NativeOrderIntent | null>(null);
const notificationMessage = shallowRef("");
const domains = useApplicationDomains(recoverStaffSession, online);
let intentBinding: NativeIntentBinding | null = null;
let selectedIntentConsumption: Promise<boolean> | null = null;
let bindingEpoch = 0;
let receptionEpoch = 0;
let disposed = false;

const staffSession = computed(() =>
  session.state.kind === "staff" ? session.state.session : null,
);
const reminderContext = computed(
  () =>
    staffSession.value && {
      identityId: staffSession.value.identity.id,
      accessToken: staffSession.value.accessToken,
    },
);

const authPending = computed(
  () =>
    restorePhase.value === "checking" ||
    session.state.kind === "pending" ||
    staffSession.value !== null,
);
const showRouteState = computed(
  () =>
    restorePhase.value === "failed" ||
    (!isLogin.value && staffSession.value === null && !loggingOut.value),
);

// Замена записи сохраняет Back и точный внутренний адрес, включая фильтр, заказ и hash.
watch([() => route.fullPath, () => session.state.kind, restorePhase], () => {
  if (restorePhase.value !== "settled") {
    return;
  }

  if (staffSession.value !== null && isLogin.value) {
    void router.replace(resolveLoginReturn(router, route.query.returnTo));
  } else if (staffSession.value === null && !isLogin.value) {
    void router.replace({
      name: "login",
      query: loggingOut.value ? {} : { returnTo: route.fullPath },
    });
  }
});

const sessionKey = computed(() => {
  const current = staffSession.value;

  if (current === null) {
    return "";
  }

  // Тот же ключ завершает работу нативных обработчиков и уничтожает сохранённые рабочие страницы.
  return `${current.identity.id}:${current.identity.employee.role}`;
});

const navigationBusy = computed(
  () =>
    notice.activeDialog !== null ||
    domains.orders.pendingOrderId !== null ||
    domains.orders.dialog !== null ||
    domains.catalog.saving ||
    domains.users.busy ||
    domains.settings.saving ||
    domains.availability.pendingChange !== null,
);

useAppUpdate(
  () =>
    restorePhase.value === "checking" ||
    loggingOut.value ||
    session.state.kind === "pending" ||
    session.state.kind === "uncertain" ||
    navigationBusy.value ||
    domains.settings.dirty ||
    domains.notifications.busy ||
    domains.notifications.firstEntryPrompt ||
    notificationIntent.value !== null,
);

const currentToast = computed(() => {
  const current = notice.current;

  return current?.scope === "auth-phone" ? null : current;
});

const noticeReturn = computed(() => {
  const source = APP_NAVIGATION.find(
    ({ section }) => section === currentToast.value?.scope,
  );

  if (
    session.state.kind !== "staff" ||
    source === undefined ||
    source.section === route.name
  ) {
    return null;
  }

  const href = {
    name: source.section,
    query: route.query,
    hash: route.hash,
  };
  const title = router.resolve(href).meta.title;
  const label =
    typeof title === "string" ? `Открыть раздел «${title}»` : "Открыть раздел";

  return { href, label };
});

const foregroundNotice = computed(() => {
  if (currentToast.value !== null) {
    return currentToast.value;
  }

  const intent = notificationIntent.value;

  if (intent === null || intent.expiresAt <= Date.now()) {
    return null;
  }

  return {
    id: intent.id,
    type: "info" as const,
    message: intent.attention
      ? "Заказы требуют внимания"
      : notificationMessage.value,
  };
});

const selectionVisible = computed(
  () => typeof foregroundNotice.value?.id === "string",
);

// Текст сохраняется до завершения анимации закрытия.
const displayedNotice = computed<typeof foregroundNotice.value>(
  (previous) => foregroundNotice.value ?? previous ?? null,
);

const noticeTimeout = computed(() => {
  if (selectionVisible.value || noticeReturn.value !== null) {
    return -1;
  }

  return currentToast.value?.type === "success"
    ? ROUTINE_NOTICE_TIMEOUT_MS
    : NOTICE_TIMEOUT_MS;
});

function dismissNotice(id: number | string) {
  if (foregroundNotice.value?.id !== id) {
    return;
  }

  if (currentToast.value !== null) {
    notice.clear();

    return;
  }

  const intent = notificationIntent.value;
  const binding = intentBinding;

  if (intent && binding && intent.id === id) {
    notificationIntent.value = null;
    void requestNativeIntent(
      binding.worker,
      "consume",
      binding.lifetime,
      intent,
    );
  }
}

watch(
  notificationIntent,
  (intent, _previous, onCleanup) => {
    selectedIntentConsumption = null;

    if (intent === null) {
      return;
    }

    const timer = globalThis.setTimeout(
      () => {
        if (notificationIntent.value === intent) {
          notificationIntent.value = null;
        }
      },
      Math.max(0, intent.expiresAt - Date.now()),
    );

    onCleanup(() => globalThis.clearTimeout(timer));
  },
  { flush: "sync" },
);

async function bindNativeIntent() {
  const epoch = ++bindingEpoch;
  const previous = intentBinding;

  intentBinding = null;
  notificationIntent.value = null;
  receptionEpoch++;

  if (previous !== null) {
    void requestNativeIntent(previous.worker, "release", previous.lifetime);
  }

  const ownerKey = sessionKey.value;

  if (!ownerKey || disposed) {
    return;
  }

  const worker = await currentIntentWorker();

  if (
    worker === null ||
    worker !== globalThis.navigator.serviceWorker.controller ||
    !bindingRequestIsCurrent(epoch, ownerKey)
  ) {
    return;
  }

  // Worker выбирает окно после клика. Здесь готовим lifetime для его challenge.
  intentBinding = {
    ownerKey,
    lifetime: globalThis.crypto.randomUUID(),
    worker,
  };
}

function bindingRequestIsCurrent(epoch: number, ownerKey: string): boolean {
  return epoch === bindingEpoch && sessionKey.value === ownerKey && !disposed;
}

async function receiveNotification(event: globalThis.MessageEvent<unknown>) {
  const binding = intentBinding;

  if (
    binding === null ||
    event.origin !== globalThis.location.origin ||
    event.source !== binding.worker ||
    !isCurrentIntentBinding(binding)
  ) {
    return;
  }

  const challenge = parseNativeViewChallenge(event.data);

  if (challenge !== null) {
    await respondToNativeChallenge(binding, challenge, event.ports[0]);

    return;
  }

  const candidate = parseNativeOrderIntent(event.data);

  if (
    candidate === null ||
    candidate.lifetime !== binding.lifetime ||
    candidate.id === notificationIntent.value?.id
  ) {
    return;
  }

  await inspectNotificationIntent(binding, candidate);
}

async function respondToNativeChallenge(
  binding: NativeIntentBinding,
  challenge: string,
  port: globalThis.MessagePort | undefined,
) {
  const worker = await currentIntentWorker();

  if (
    port !== undefined &&
    worker === binding.worker &&
    isCurrentIntentBinding(binding)
  ) {
    port.postMessage({
      type: "expressa-view-response",
      challenge,
      lifetime: binding.lifetime,
    });
  }

  port?.close();
}

async function inspectNotificationIntent(
  binding: NativeIntentBinding,
  candidate: NativeOrderIntent,
) {
  const epoch = ++receptionEpoch;
  const current = await requestNativeIntent(
    binding.worker,
    "inspect",
    binding.lifetime,
    candidate,
  );

  if (!current) {
    return;
  }

  // Более новый клик или смена сотрудника либо сервис-воркера отменяют ожидающий `inspect`.
  if (epoch !== receptionEpoch || !isCurrentIntentBinding(binding)) {
    return;
  }

  if (candidate.expiresAt <= Date.now()) {
    return;
  }

  notificationMessage.value =
    notificationIntent.value !== null &&
    notificationIntent.value.orderId !== candidate.orderId
      ? APP_MESSAGES.notificationReplaced
      : APP_MESSAGES.notificationSelected;
  notificationIntent.value = candidate;
}

function isCurrentIntentBinding(binding: NativeIntentBinding): boolean {
  return (
    intentBinding === binding &&
    binding.ownerKey === sessionKey.value &&
    globalThis.navigator.serviceWorker.controller === binding.worker
  );
}

async function openNotification(noticeId: string | number) {
  const intent = notificationIntent.value;
  const binding = intentBinding;

  if (intent === null || intent.id !== noticeId || binding === null) {
    return;
  }

  if (navigationBusy.value || !isCurrentIntentBinding(binding)) {
    return;
  }

  // Если за время consume откроют диалог, подтверждение останется у этого
  // выбора. Переход возможен только при следующем явном нажатии.
  selectedIntentConsumption ??= requestNativeIntent(
    binding.worker,
    "consume",
    binding.lifetime,
    intent,
  );
  const accepted = await selectedIntentConsumption;

  if (notificationIntent.value !== intent || !isCurrentIntentBinding(binding)) {
    return;
  }

  if (!accepted || intent.expiresAt <= Date.now()) {
    notificationIntent.value = null;
    notice.show("warning", APP_MESSAGES.notificationExpired, "notifications");

    return;
  }

  if (navigationBusy.value) {
    return;
  }

  notificationIntent.value = null;

  await navigateToOrder(intent.orderId, intent.attention);
}

function openReminderOrder(id?: string) {
  const selected = notificationIntent.value;

  if (selected && (selected.orderId === id || (!id && selected.attention))) {
    dismissNotice(selected.id);
  }

  void navigateToOrder(id, !id);
}

async function navigateToOrder(id: string | undefined, attention = false) {
  try {
    await router.push({
      name: "orders",
      query: attention ? { attention: "1" } : { ...route.query, order: id },
      hash: route.hash,
    });
  } catch {
    notice.show("error", APP_MESSAGES.navigationFailure, "navigation");
  }
}

function recoverStaffSession() {
  const current = staffSession.value;

  if (current !== null && globalThis.document.visibilityState === "visible") {
    void current.accessToken();
  }
}

async function logout() {
  // Переход session в pending очищает domains; proof фиксируется до logout.
  const supplier = captureLogoutProofSupplier();

  loggingOut.value = true;
  const ended = await session.logout(supplier);

  loggingOut.value = false;

  if (disposed) {
    return;
  }

  if (!ended && session.state.kind === "uncertain") {
    notice.show("error", APP_MESSAGES.logoutUnconfirmed, "auth");
  }
}

function captureLogoutProofSupplier(): LogoutProofSupplier | undefined {
  const current = session.state;

  if (current.kind !== "staff") {
    return undefined;
  }

  return domains.notifications.logoutProofSupplier({
    identityId: current.session.identity.id,
    accessToken: current.session.accessToken,
  });
}

async function restoreSession() {
  if (session.state.kind === "pending") {
    return;
  }

  restorePhase.value = "checking";
  const outcome = await session.restore();

  if (disposed) {
    return;
  }

  if (outcome.kind === "uncertain" || outcome.kind === "unavailable") {
    restorePhase.value = "failed";

    return;
  }

  restorePhase.value = "settled";
}

watch(
  () => session.state.kind,
  (kind, previous) => {
    if (kind === "staff" || previous === "staff") {
      notice.clear();
    }

    if (previous === "staff" && (kind === "anonymous" || kind === "denied")) {
      notice.show("error", STAFF_SESSION_EXPIRED_MESSAGE, "auth");
    }

    if (kind !== "staff") {
      notificationIntent.value = null;
      globalThis.document.title = formatAppDocumentTitle();
    }
  },
  { flush: "sync" },
);

watch(
  sessionKey,
  (key, previous) => {
    if (key && previous) {
      notice.clear();
    }

    void bindNativeIntent();
  },
  { flush: "sync" },
);
const removeNavigationError = router.onError(() =>
  notice.show("error", APP_MESSAGES.navigationFailure, "navigation"),
);
const removeNavigationComplete = router.afterEach((to, _from, failure) => {
  // Сообщение об истечении или отказе сеанса относится к открывающейся форме входа.
  const keepLoginMessage =
    to.name === "login" &&
    (notice.current?.scope === "auth" ||
      notice.current?.scope === "auth-phone");

  if (!failure && !keepLoginMessage) {
    notice.clear();
  }
});

function handleNotificationMessage(
  event: globalThis.MessageEvent<unknown>,
): void {
  void receiveNotification(event);
}

function handleControllerChange(): void {
  void bindNativeIntent();
}

if ("serviceWorker" in globalThis.navigator) {
  globalThis.navigator.serviceWorker.addEventListener(
    "message",
    handleNotificationMessage,
  );
  globalThis.navigator.serviceWorker.addEventListener(
    "controllerchange",
    handleControllerChange,
  );
}

onMounted(() => {
  globalThis.document.addEventListener("visibilitychange", recoverStaffSession);
  globalThis.addEventListener("pageshow", recoverStaffSession);
  void restoreSession();
});

onScopeDispose(() => {
  disposed = true;
  void bindNativeIntent();
  removeNavigationError();
  removeNavigationComplete();
  globalThis.document.removeEventListener(
    "visibilitychange",
    recoverStaffSession,
  );
  globalThis.removeEventListener("pageshow", recoverStaffSession);
  notice.clear();

  if ("serviceWorker" in globalThis.navigator) {
    globalThis.navigator.serviceWorker.removeEventListener(
      "controllerchange",
      handleControllerChange,
    );
    globalThis.navigator.serviceWorker.removeEventListener(
      "message",
      handleNotificationMessage,
    );
  }

  session.invalidate();
});
</script>

<style scoped>
.app-toast__action {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
  text-decoration: underline;
  cursor: pointer;
}
.app-toast__action:disabled {
  color: var(--color-foreground-muted);
  cursor: default;
}
.app-toast__action:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
</style>
