<template>
  <div v-bind="$attrs" class="shell-navigation">
    <header class="shell-navigation__mobile-header">
      <ui-btn
        type="button"
        class="shell-navigation__brand shell-navigation__brand--mobile-button"
        aria-label="Перейти в меню"
        @click="emit('navigate', 'menu')"
      >
        <CustomerBrand />
      </ui-btn>
      <div
        class="shell-navigation__header-actions shell-navigation__header-actions--end"
      >
        <ui-icon-btn
          ref="mobileAccount"
          type="button"
          aria-label="Аккаунт"
          aria-haspopup="dialog"
          @click="emit('openAccount')"
        >
          <UserRound aria-hidden="true" :size="18" :stroke-width="2.5" />
        </ui-icon-btn>
        <ui-icon-btn
          type="button"
          class="shell-navigation__orders-button"
          aria-label="История заказов"
          :aria-description="activeOrdersDescription"
          :aria-current="
            props.activeDestination === 'orders' ? 'page' : undefined
          "
          @click="emit('navigate', 'orders')"
        >
          <History aria-hidden="true" :size="18" :stroke-width="2.5" />
          <ui-badge
            v-if="props.activeOrdersCount"
            class="shell-navigation__badge"
            tone="info"
            aria-hidden="true"
          >
            {{ props.activeOrdersCount }}
          </ui-badge>
        </ui-icon-btn>
        <ui-icon-btn
          type="button"
          class="shell-navigation__cart-button"
          aria-label="Корзина"
          @click="emit('navigate', 'cart')"
        >
          <ShoppingCart aria-hidden="true" :size="17" :stroke-width="2.5" />
          <ui-badge
            v-if="props.cartCount"
            class="shell-navigation__badge"
            tone="info"
          >
            {{ props.cartCount }}
          </ui-badge>
        </ui-icon-btn>
      </div>
    </header>

    <aside class="shell-navigation__sidebar">
      <ui-btn
        type="button"
        class="shell-navigation__brand shell-navigation__brand--button"
        @click="emit('navigate', 'menu')"
      >
        <CustomerBrand />
      </ui-btn>
      <nav class="shell-navigation__nav" aria-label="Основная навигация">
        <ui-btn
          v-for="item in navigationItems"
          :key="item.destination"
          :class="{
            'shell-navigation__nav-button--active':
              props.activeDestination === item.destination &&
              (item.destination !== 'menu' || !props.selectedCategoryId),
          }"
          :aria-current="
            props.activeDestination === item.destination &&
            (item.destination !== 'menu' || !props.selectedCategoryId)
              ? 'page'
              : undefined
          "
          :aria-description="
            item.destination === 'orders' ? activeOrdersDescription : undefined
          "
          type="button"
          @click="emit('navigate', item.destination)"
        >
          <component :is="item.icon" aria-hidden="true" />
          <span>{{ item.label }}</span>
          <ui-badge
            v-if="item.destination === 'cart' && props.cartCount"
            class="shell-navigation__badge"
            tone="info"
          >
            {{ props.cartCount }}
          </ui-badge>
          <ui-badge
            v-else-if="item.destination === 'orders' && props.activeOrdersCount"
            class="shell-navigation__badge"
            tone="info"
            aria-hidden="true"
          >
            {{ props.activeOrdersCount }}
          </ui-badge>
        </ui-btn>
      </nav>
      <p class="shell-navigation__nav-title">Категории</p>
      <nav
        class="shell-navigation__nav shell-navigation__category-nav"
        aria-label="Категории"
      >
        <ui-btn
          v-for="item in props.categories"
          :key="item.id"
          :class="{
            'shell-navigation__nav-button--active':
              props.selectedCategoryId === item.id,
          }"
          :aria-current="
            props.selectedCategoryId === item.id ? 'page' : undefined
          "
          type="button"
          @click="emit('selectCategory', item.id)"
        >
          {{ item.name }}
        </ui-btn>
      </nav>
      <div class="shell-navigation__spacer" />
      <ui-btn
        ref="desktopAccount"
        type="button"
        class="shell-navigation__account"
        @click="accountControl.action()"
      >
        <UserRound aria-hidden="true" />
        {{ accountControl.label }}
      </ui-btn>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import type { Component } from "vue";
import { History, House, ShoppingCart, UserRound } from "lucide-vue-next";
import UiBadge from "@/shared/ui/customer/badge/UiBadge.vue";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import CustomerBrand from "./CustomerBrand.vue";
import type {
  AccountNavigationHandle,
  ShellNavigationEmits,
  ShellNavigationItem,
  ShellNavigationProps,
} from "./ShellNavigation.types";

defineOptions({ inheritAttrs: false });

const props = defineProps<ShellNavigationProps>();
const emit = defineEmits<ShellNavigationEmits>();
const mobileAccount = useTemplateRef("mobileAccount");
const desktopAccount = useTemplateRef("desktopAccount");
const activeOrdersDescription = computed(() =>
  props.activeOrdersCount
    ? `Активных заказов — ${props.activeOrdersCount}`
    : undefined,
);

defineExpose<AccountNavigationHandle>({ getAccountTrigger });

const navigationItems = [
  { destination: "menu", label: "Меню", icon: House },
  { destination: "orders", label: "История", icon: History },
  { destination: "cart", label: "Корзина", icon: ShoppingCart },
] satisfies (ShellNavigationItem & { icon: Component })[];

const accountControl = computed(() => ({
  label: props.isAuthenticated ? "Профиль" : "Войти",
  action: () => emit("openAccount"),
}));

function getAccountTrigger(): HTMLElement | null {
  // Оба варианта остаются в DOM; CSS скрывает неактивную оболочку.
  for (const target of [mobileAccount.value?.$el, desktopAccount.value?.$el]) {
    if (target instanceof HTMLElement && target.getClientRects().length > 0) {
      return target;
    }
  }

  return null;
}
</script>

<style scoped lang="scss">
.shell-navigation {
  display: contents;
}

.shell-navigation__mobile-header {
  position: fixed;
  inset-inline: 0;
  top: 0;
  z-index: 3;
  display: flex;
  height: var(--customer-size-shell-header);
  align-items: center;
  column-gap: var(--customer-space-3);
  padding-inline: max(
      var(--customer-space-9),
      env(safe-area-inset-left, var(--customer-space-9))
    )
    max(
      var(--customer-space-9),
      env(safe-area-inset-right, var(--customer-space-9))
    );
  background: var(--customer-background);
}

.shell-navigation__header-actions {
  display: flex;
  flex: 0 0 auto;
  gap: var(--customer-space-5);
}

.shell-navigation__header-actions--end {
  margin-left: auto;
  justify-content: end;
}

.shell-navigation__header-actions .ui-icon-btn {
  position: relative;
  display: grid;
  width: calc(var(--customer-space-12) * 2);
  min-width: calc(var(--customer-space-12) * 2);
  height: calc(var(--customer-space-12) * 2);
  min-height: calc(var(--customer-space-12) * 2);
  place-items: center;
  color: var(--customer-text);
  background: var(--customer-surface-control);
  border: 1px solid var(--customer-color-white-50);
  border-radius: var(--customer-radius-md);
  font-weight: var(--customer-font-weight-black);
}

.shell-navigation__mobile-header .shell-navigation__brand {
  flex: 0 1 auto;
  margin-right: auto;
  margin-left: 0;
  min-height: calc(var(--customer-space-12) * 2);
  max-width: 100%;
  min-width: 0;
  padding: 0;
  white-space: nowrap;
}

.shell-navigation__brand {
  display: inline-flex;
  align-items: center;
  color: var(--customer-text);
}

@media (max-width: 359px) {
  .shell-navigation__mobile-header {
    column-gap: 0;
    padding-inline: max(
        var(--customer-space-5),
        env(safe-area-inset-left, var(--customer-space-5))
      )
      max(
        var(--customer-space-5),
        env(safe-area-inset-right, var(--customer-space-5))
      );
  }
}

.shell-navigation__brand--button {
  justify-content: flex-start;
  padding: 0;
  text-align: left;
  background: transparent;
  border: 0;
}

.shell-navigation__brand--mobile-button {
  justify-content: center;
  background: transparent;
  border: 0;
  border-radius: var(--customer-radius-md);
}

.shell-navigation__brand--mobile-button:focus-visible {
  outline: 2px solid var(--customer-color-focus);
  outline-offset: 2px;
}

@media (max-width: 359px) {
  .shell-navigation__header-actions .ui-icon-btn {
    width: 44px;
    min-width: 44px;
    height: 44px;
    min-height: 44px;
  }

  .shell-navigation__header-actions {
    gap: var(--customer-space-3);
  }

  .shell-navigation__mobile-header .shell-navigation__brand {
    min-height: 44px;
  }
}

.shell-navigation__badge {
  display: grid;
  min-width: var(--customer-font-size-xl);
  height: var(--customer-font-size-xl);
  place-items: center;
  padding: 0 var(--customer-space-3);
  color: var(--customer-text);
  background: var(--customer-primary);
  border-radius: var(--customer-radius-pill);
  font-size: var(--customer-font-size-caption);
  font-weight: var(--customer-font-weight-black);
}

.shell-navigation__cart-button .shell-navigation__badge {
  position: absolute;
  top: calc(var(--customer-space-1) * -1);
  right: calc(var(--customer-space-1) * -1);
}

.shell-navigation__orders-button .shell-navigation__badge {
  position: absolute;
  bottom: calc(var(--customer-space-1) * -1);
  right: calc(var(--customer-space-1) * -1);
}

.shell-navigation__sidebar {
  display: none;
}

@media (min-width: 1024px) {
  .shell-navigation__mobile-header {
    display: none;
  }

  .shell-navigation__sidebar {
    position: sticky;
    top: 0;
    display: flex;
    width: var(--customer-size-shell-sidebar);
    height: 100dvh;
    flex: 0 0 auto;
    flex-direction: column;
    padding: var(--customer-space-15) var(--customer-space-11);
    background: var(--customer-surface-sidebar);
    border-right: calc(var(--customer-space-1) / 2) solid
      var(--customer-border-subtle-on-brand);
  }

  .shell-navigation__nav {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--customer-space-3);
    margin-top: var(--customer-space-16);
  }

  .shell-navigation__category-nav {
    flex: 0 1 auto;
    gap: var(--customer-space-1);
    min-height: 0;
    margin-top: 0;
    overflow-y: auto;
  }

  .shell-navigation__nav-title {
    margin: var(--customer-space-15) 0 var(--customer-space-6)
      var(--customer-space-7);
    color: var(--customer-text-faint-on-brand);
    font-size: var(--customer-font-size-2xs);
    font-weight: var(--customer-font-weight-extrabold);
    letter-spacing: var(--customer-letter-spacing-overline);
    text-transform: uppercase;
  }

  .shell-navigation__nav .ui-btn {
    display: flex;
    flex-shrink: 0;
    min-height: 44px;
    align-items: center;
    justify-content: flex-start;
    gap: var(--customer-space-7);
    padding: var(--customer-space-6) var(--customer-space-7);
    color: var(--customer-text-strong-on-brand);
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: var(--customer-radius-md);
    font-size: var(--customer-font-size-body);
    font-weight: var(--customer-font-weight-extrabold);
  }

  .shell-navigation__nav .ui-btn > svg {
    width: var(--customer-font-size-lg);
    height: var(--customer-font-size-lg);
  }

  .shell-navigation__nav .shell-navigation__nav-button--active {
    color: var(--customer-background);
    background: var(--customer-surface);
  }

  .shell-navigation__nav .shell-navigation__badge {
    margin-left: auto;
  }

  .shell-navigation__spacer {
    flex: 1;
  }

  .shell-navigation__account {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: flex-start;
    gap: var(--customer-space-5);
    width: 100%;
    margin-bottom: var(--customer-space-7);
    padding: var(--customer-space-7);
    color: var(--customer-text);
    text-align: left;
    background: var(--customer-surface-note);
    border: calc(var(--customer-space-1) / 2) solid
      var(--customer-surface-control);
    border-radius: var(--customer-radius-sm);
    font-size: var(--customer-font-size-xs);
    font-weight: var(--customer-font-weight-extrabold);
  }

  .shell-navigation__account > svg {
    width: var(--customer-font-size-body);
    height: var(--customer-font-size-body);
  }
}

@media (min-width: 1024px) and (max-height: 32rem) {
  .shell-navigation__sidebar {
    padding-block: var(--customer-space-7);
  }

  .shell-navigation__nav {
    margin-top: var(--customer-space-7);
  }

  .shell-navigation__category-nav {
    margin-top: 0;
  }

  .shell-navigation__nav-title {
    margin-block: var(--customer-space-7) var(--customer-space-4);
  }

  .shell-navigation__account {
    margin-bottom: 0;
  }
}
</style>
