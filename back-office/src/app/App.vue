<template>
  <VApp>
    <AppContent
      v-if="staffSession !== null"
      :key="sessionKey"
      :session="staffSession"
      :notification-order="notificationOrder"
      :notification-message="notificationMessage"
      :navigation-busy="navigationBusy"
      @open-notification="openNotification"
      @logout="logout"
      @session-expired="expireStaffSession"
    />
    <KeepAlive :max="1">
      <AuthPage
        v-if="staffSession === null"
        :session-pending="restoring || session.state.kind === 'pending'"
      />
    </KeepAlive>
    <VSnackbar
      :key="displayedNotice?.id ?? 0"
      class="app-toast"
      :class="{
        'app-toast--dialog': notice.activeDialog !== null,
        'app-toast--routine': routineNotice,
      }"
      :attach="notice.activeDialog ?? false"
      location="top"
      variant="text"
      :model-value="currentToast !== null"
      :timeout="noticeTimeout"
      :z-index="2500"
      @update:model-value="updateNoticeVisibility"
    >
      <SourceToast
        v-if="displayedNotice"
        :type="displayedNotice.type"
        :message="displayedNotice.message"
        @dismiss="dismissNotice"
      >
        <template v-if="noticeReturn" #action>
          <RouterLink class="app-toast__return" :to="noticeReturn.href">
            {{ noticeReturn.label }}
          </RouterLink>
        </template>
      </SourceToast>
    </VSnackbar>
  </VApp>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, shallowRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { VSnackbar } from "vuetify/components/VSnackbar";
import {
  currentIntentWorker,
  parseNativeOrderIntent,
  parseNativeViewChallenge,
  requestNativeIntent,
} from "../modules/notifications/native-intent";
import type { NativeOrderIntent } from "../modules/notifications/native-intent.types";
import type { NativeIntentBinding } from "./App.types";
import type { OperationNotice } from "../shared/ui/SourceToast/SourceToast.types";
import type { LogoutProofSupplier } from "../modules/session/session.types";
import { useSessionStore } from "../modules/session/session.store";
import {
  NOTICE_TIMEOUT_MS,
  ROUTINE_NOTICE_TIMEOUT_MS,
  STAFF_SESSION_EXPIRED_MESSAGE,
} from "../shared/ui/SourceToast/SourceToast.constants";
import { APP_NAVIGATION } from "../layouts/AppNavigation.constants";
import AuthPage from "../modules/auth/AuthPage.vue";
import { AUTH_MESSAGES } from "../modules/auth/useAuthEntry.constants";
import SourceToast from "../shared/ui/SourceToast/SourceToast.vue";
import { useOperationNoticeStore } from "../shared/ui/SourceToast/operation-notice.store";
import { provideOnlineStatus } from "../shared/ui/operations/useOperationsReadState";
import AppContent from "./AppContent.vue";
import { APP_MESSAGES } from "./App.constants";
import { useApplicationDomains } from "./useApplicationDomains";

const session = useSessionStore();
const notice = useOperationNoticeStore();

const online = provideOnlineStatus();

const route = useRoute();
const router = useRouter();
const navigationQuery = computed(() => {
  const query = { ...route.query };

  delete query.section;

  return query;
});
const restoring = shallowRef(true);
const notificationIntent = shallowRef<NativeOrderIntent | null>(null);
const notificationMessage = shallowRef("");
const domains = useApplicationDomains(expireStaffSession, online);
let intentBinding: NativeIntentBinding | null = null;
let bindingEpoch = 0;
let receptionEpoch = 0;
let disposed = false;

const staffSession = computed(() =>
  session.state.kind === "staff" ? session.state.session : null,
);

const sessionKey = computed(() => {
  const current = staffSession.value;

  if (current === null) {
    return "";
  }

  // Тот же ключ завершает работу нативных обработчиков и уничтожает сохранённые рабочие страницы.
  return `${current.identity.id}:${current.identity.employee.role}:${current.accessToken}`;
});

const notificationOrder = computed(
  () => notificationIntent.value?.orderId ?? null,
);

const navigationBusy = computed(
  () =>
    domains.orders.pendingOrderId !== null ||
    domains.orders.dialog !== null ||
    domains.catalog.saving ||
    domains.users.busy ||
    domains.settings.saving ||
    domains.availability.pendingChange !== null,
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
    query: navigationQuery.value,
    hash: route.hash,
  };
  const title = router.resolve(href).meta.title;
  const label =
    typeof title === "string" ? `Открыть раздел «${title}»` : "Открыть раздел";

  return { href, label };
});

// Сохраняет текст на время анимации закрытия.
const displayedNotice = computed<OperationNotice | undefined>(
  (previous) => currentToast.value ?? previous,
);

const routineNotice = computed(
  () =>
    displayedNotice.value?.type === "success" &&
    noticeReturn.value === null &&
    notice.activeDialog === null,
);

const noticeTimeout = computed(() => {
  if (noticeReturn.value !== null) {
    return -1;
  }

  return routineNotice.value ? ROUTINE_NOTICE_TIMEOUT_MS : NOTICE_TIMEOUT_MS;
});

function dismissNotice() {
  if (currentToast.value === null) {
    return;
  }

  const dialog = notice.activeDialog;
  const focused = globalThis.document.activeElement;

  notice.clear();

  if (dialog?.contains(focused) && focused?.closest(".app-toast")) {
    dialog.focus({ preventScroll: true });
  }
}

function updateNoticeVisibility(visible: boolean) {
  if (!visible) {
    dismissNotice();
  }
}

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

  if (worker === null) {
    return;
  }

  if (epoch !== bindingEpoch || sessionKey.value !== ownerKey || disposed) {
    return;
  }

  const lifetime = globalThis.crypto.randomUUID();
  const accepted = await requestNativeIntent(worker, "claim", lifetime);

  if (!accepted) {
    return;
  }

  if (epoch !== bindingEpoch || sessionKey.value !== ownerKey || disposed) {
    return;
  }

  intentBinding = { ownerKey, lifetime, worker };
}

async function receiveNotification(event: globalThis.MessageEvent<unknown>) {
  const binding = intentBinding;

  if (
    binding === null ||
    event.origin !== globalThis.location.origin ||
    event.source !== binding.worker ||
    globalThis.navigator.serviceWorker.controller !== binding.worker ||
    binding.ownerKey !== sessionKey.value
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
  return intentBinding === binding && binding.ownerKey === sessionKey.value;
}

async function openNotification() {
  const intent = notificationIntent.value;
  const binding = intentBinding;

  if (intent === null || binding === null) {
    return;
  }

  if (navigationBusy.value || binding.ownerKey !== sessionKey.value) {
    return;
  }

  const accepted = await requestNativeIntent(
    binding.worker,
    "consume",
    binding.lifetime,
    intent,
  );

  if (
    intentBinding !== binding ||
    notificationIntent.value !== intent ||
    binding.ownerKey !== sessionKey.value
  ) {
    return;
  }

  notificationIntent.value = null;

  if (!accepted || navigationBusy.value) {
    notice.show("warning", APP_MESSAGES.notificationExpired, "notifications");

    return;
  }

  try {
    await router.push({
      name: "orders",
      query: { ...navigationQuery.value, order: intent.orderId },
      hash: route.hash,
    });
  } catch {
    notice.show("error", APP_MESSAGES.navigationFailure, "navigation");
  }
}

function expireStaffSession() {
  session.invalidate();
}

async function logout() {
  // Переход session в pending очищает domains; proof фиксируется до logout.
  const supplier = captureLogoutProofSupplier();
  const ended = await session.logout(supplier);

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

  if (current.session.identity.employee.role !== "barista") {
    return undefined;
  }

  return domains.notifications.logoutProofSupplier({
    identityId: current.session.identity.id,
    accessToken: current.session.accessToken,
  });
}

async function restoreSession() {
  const outcome = await session.restore();

  if (disposed) {
    return;
  }

  restoring.value = false;

  if (outcome.kind === "denied") {
    notice.show("error", AUTH_MESSAGES.accessDenied, "auth-phone");
  } else if (outcome.kind === "uncertain" || outcome.kind === "unavailable") {
    notice.show("error", APP_MESSAGES.restoreFailure, "auth");
  }
}

watch(
  () => session.state.kind,
  (kind, previous) => {
    if (kind === "staff" || previous === "staff") {
      notice.clear();
    }

    if (kind !== "staff") {
      notificationIntent.value = null;
      globalThis.document.title = "Expressa Admin";
    }

    if (!disposed && previous === "staff" && kind === "anonymous") {
      notice.show("error", STAFF_SESSION_EXPIRED_MESSAGE, "auth");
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
const removeNavigationComplete = router.afterEach((_to, _from, failure) => {
  if (!failure) {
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

onMounted(restoreSession);

onScopeDispose(() => {
  disposed = true;
  void bindNativeIntent();
  removeNavigationError();
  removeNavigationComplete();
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
:global(.app-toast.v-snackbar) {
  margin-block-start: 24px;
}
:global(.app-toast .v-snackbar__wrapper) {
  min-width: 0;
  overflow: visible;
}
:global(.app-toast .v-snackbar__content) {
  padding: 0;
}
:global(.app-toast--dialog.v-snackbar) {
  position: static;
  margin: 16px 0 0;
}
:global(.app-toast--dialog .v-snackbar__wrapper) {
  position: relative;
  max-width: 100%;
}
:global(.app-toast--dialog .source-toast) {
  width: min(100%, 356px);
}
.app-toast__return {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 19.5px;
}
.app-toast__return:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
@media (max-width: 767px) {
  :global(.app-toast.v-snackbar) {
    margin-block-start: 16px;
  }
  :global(.app-toast--routine.v-snackbar) {
    margin-block-start: 60px;
  }
}
</style>
