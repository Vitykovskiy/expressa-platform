<template>
  <details ref="history" class="customer-orders" @toggle="openHistory">
    <summary class="customer-orders__heading">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 12h6m-6 4h6M7 12h.01M7 16h.01"
        />
      </svg>
      <span>История заказов</span>
      <span class="customer-orders__chevron" aria-hidden="true" />
    </summary>
    <ul
      v-if="orders.length"
      ref="orderList"
      class="customer-orders__list"
      aria-label="Заказы клиента"
    >
      <li v-for="order in orders" :key="order.id">
        <details class="customer-orders__order" @toggle="revealOpenOrder">
          <summary class="customer-orders__row">
            <span>
              <strong>№{{ displayOrderNumber(order.number) }}</strong>
              <time :datetime="order.createdAt">
                {{ CUSTOMER_EVENT_FORMAT.format(new Date(order.createdAt)) }}
              </time>
            </span>
            <span class="customer-orders__total">
              <strong>{{ order.total }} ₽</strong>
              <span
                class="customer-orders__status"
                :class="{
                  'customer-orders__status--cancelled': order.rejected,
                  'customer-orders__status--issued':
                    !order.rejected && order.stage === 'ISSUED',
                }"
              >
                {{
                  order.rejected
                    ? "Отменён"
                    : CUSTOMER_ORDER_STATUS[order.stage]
                }}
              </span>
            </span>
            <span class="customer-orders__chevron" aria-hidden="true" />
          </summary>
          <ul class="customer-orders__items" aria-label="Позиции заказа">
            <li v-for="(item, index) in order.items" :key="index">
              <span>{{ item.productName }} × {{ item.quantity }}</span>
              <span>{{ item.lineTotal }} ₽</span>
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <p v-else-if="phase === 'ready'" class="customer-orders__message">
      Заказов пока нет.
    </p>
    <p
      v-if="phase === 'loading'"
      class="customer-orders__message"
      role="status"
    >
      Загружаем заказы…
    </p>
    <p v-if="phase === 'failed'" class="customer-orders__message" role="alert">
      Не удалось загрузить заказы. Попробуйте ещё раз.
    </p>
    <OperationsButton
      v-if="pageAction"
      v-bind="pageActionAttributes"
      class="customer-orders__more"
      kind="secondary"
      :label="pageAction === 'retry' ? 'Повторить' : 'Показать ещё'"
      @click="load"
    />
  </details>
</template>

<script setup lang="ts">
import { displayOrderNumber } from "../../../shared/order-number";
import type { AccessTokenSource } from "../../../shared/api/request.types";
import {
  computed,
  nextTick,
  onScopeDispose,
  shallowRef,
  useTemplateRef,
} from "vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";
import { readCustomerOrders } from "../users.api";
import {
  CUSTOMER_EVENT_FORMAT,
  CUSTOMER_ORDER_STATUS,
} from "../users.constants";
import type { CustomerOrder } from "../users.types";

const props = defineProps<{
  readonly customerId: string;
  readonly accessToken: AccessTokenSource;
}>();
const emit = defineEmits<{ sessionExpired: [] }>();
const controller = new AbortController();
const phase = shallowRef<"idle" | "loading" | "ready" | "failed">("idle");
const orders = shallowRef<readonly CustomerOrder[]>([]);
const nextCursor = shallowRef<string | null>(null);
const pageAction = shallowRef<"more" | "retry" | null>(null);
const pageActionAttributes = computed(() => ({
  "aria-disabled": phase.value === "loading" ? true : undefined,
}));
const history = useTemplateRef<globalThis.HTMLDetailsElement>("history");
const orderList = useTemplateRef<globalThis.HTMLUListElement>("orderList");

function openHistory(event: Event) {
  const section = event.currentTarget;

  if (
    section instanceof globalThis.HTMLDetailsElement &&
    section.open &&
    phase.value === "idle"
  ) {
    void load();
  }
}

function revealOpenOrder(event: Event) {
  const order = event.currentTarget;

  if (order instanceof globalThis.HTMLDetailsElement && order.open) {
    order.scrollIntoView({ block: "nearest" });
  }
}

async function load(event?: MouseEvent) {
  if (phase.value === "loading") {
    return;
  }

  const requestedCursor = nextCursor.value;
  const button = event?.currentTarget;

  phase.value = "loading";
  const outcome = await readCustomerOrders(
    props.accessToken,
    props.customerId,
    requestedCursor,
    controller.signal,
  );

  if (controller.signal.aborted) {
    return;
  }

  if (outcome.kind === "session-expired") {
    emit("sessionExpired");

    return;
  }

  if (outcome.kind !== "loaded") {
    showRetry();

    return;
  }

  const page = outcome.page;
  const visibleIds = new Set(orders.value.map(({ id }) => id));

  if (
    (page.nextCursor !== null &&
      (page.nextCursor === requestedCursor || page.orders.length === 0)) ||
    page.orders.some(({ id }) => visibleIds.has(id))
  ) {
    showRetry();

    return;
  }

  const firstNewIndex = orders.value.length;
  const restoreFocus =
    page.nextCursor === null && button === globalThis.document.activeElement;

  orders.value = [...orders.value, ...page.orders];
  nextCursor.value = page.nextCursor;
  pageAction.value = page.nextCursor === null ? null : "more";
  phase.value = "ready";

  if (restoreFocus) {
    await nextTick();
    focusNewOrder(firstNewIndex);
  }
}

function showRetry() {
  pageAction.value = "retry";
  phase.value = "failed";
}

function focusNewOrder(index: number) {
  if (
    !history.value?.open ||
    globalThis.document.activeElement !== globalThis.document.body
  ) {
    return;
  }

  const summary =
    orderList.value?.children.item(index)?.querySelector("summary") ??
    history.value.querySelector("summary");

  summary?.focus();
}

onScopeDispose(() => controller.abort());
</script>

<style scoped>
.customer-orders {
  border-top: 1px solid var(--color-border);
}
.customer-orders summary {
  list-style: none;
  cursor: pointer;
}
.customer-orders summary::-webkit-details-marker {
  display: none;
}
.customer-orders summary:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.customer-orders__heading {
  display: grid;
  grid-template-columns: 18px 1fr 8px;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 600;
}
.customer-orders__heading svg {
  color: var(--color-foreground-muted);
}
.customer-orders__chevron {
  width: 6px;
  height: 6px;
  border: solid var(--color-foreground-muted);
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}
.customer-orders[open] > summary .customer-orders__chevron,
.customer-orders__order[open] > summary .customer-orders__chevron {
  transform: rotate(225deg);
}
.customer-orders__list,
.customer-orders__items {
  margin: 0;
  padding: 0;
  list-style: none;
}
.customer-orders__list {
  max-height: min(44dvh, 360px);
  overflow-y: auto;
}
.customer-orders__order {
  border-top: 1px solid var(--color-border);
}
.customer-orders__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 8px;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding-block: 8px;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.customer-orders__row time,
.customer-orders__status {
  display: block;
  color: var(--color-foreground-muted);
  font-size: 12px;
  line-height: 17px;
}
.customer-orders__total {
  text-align: end;
}
.customer-orders__status--cancelled {
  color: var(--color-danger);
}
.customer-orders__status--issued {
  color: var(--operations-confirmed-foreground);
}
.customer-orders__items {
  margin-bottom: 10px;
  padding-inline: 10px;
  border-radius: var(--radius-control);
  background: var(--color-background);
  font-size: 13px;
}
.customer-orders__items li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  padding-block: 7px;
  overflow-wrap: anywhere;
}
.customer-orders__items li + li {
  border-top: 1px solid var(--color-border);
}
.customer-orders__message {
  margin: 8px 0;
  color: var(--color-foreground-muted);
  font-size: 14px;
}
.customer-orders__more {
  min-height: 44px;
  margin-top: 8px;
}
</style>
