<template>
  <section
    ref="directory"
    class="users-content"
    tabindex="-1"
    aria-label="Пользователи"
  >
    <OperationsPageHeader class="users-content__header" title="Пользователи">
      <template #actions>
        <button
          v-if="employeesSelected && !props.readFailure"
          class="users-content__add"
          type="button"
          @click="requestCreate"
        >
          <img :src="USER_ASSETS.plus" alt="" />Добавить
        </button>
      </template>
    </OperationsPageHeader>
    <OperationsTabs
      class="users-content__identity-tabs"
      label="Сотрудники и клиенты"
      :options="USERS_TABS"
      :model-value="props.tab"
      :disabled="props.dialogSuspended"
      @update:model-value="selectTab"
    />
    <div class="users-content__search">
      <OperationsInput
        type="search"
        label="Фильтр по имени или телефону"
        hide-label
        placeholder="Фильтр по имени или телефону"
        :model-value="props.query"
        :disabled="props.dialogSuspended"
        @update:model-value="emit('update:query', $event)"
      />
    </div>
    <OperationsTabs
      v-if="employeesSelected"
      class="users-content__filters"
      label="Роль и рабочий доступ сотрудника"
      :options="USERS_FILTERS"
      :model-value="props.filter"
      :disabled="props.dialogSuspended"
      @update:model-value="selectFilter"
    />
    <div class="users-content__results" :aria-busy="props.loading">
      <OperationsSkeleton
        v-if="props.loading && props.readFailure !== 'offline'"
        :label="loadingMessage"
        v-bind="SKELETON_SHAPES.rows"
      />
      <OperationsScreenState
        v-else-if="props.readFailure"
        :read-failure="props.readFailure"
        :description="readFailureDescription"
        :action-disabled="props.loading"
        announce
        @action="emit('retry')"
      />
      <ul
        v-else-if="hasEmployees"
        class="users-content__list"
        aria-label="Сотрудники"
      >
        <UserRow
          v-for="user in props.employees"
          :key="user.id"
          :user="user"
          @role="(userId, trigger) => emit('role', userId, trigger)"
          @access="(userId, trigger) => emit('access', userId, trigger)"
        />
      </ul>
      <ul
        v-else-if="hasCustomers"
        class="users-content__list"
        aria-label="Клиенты"
      >
        <CustomerRow
          v-for="customer in props.customers"
          :key="customer.id"
          :customer="customer"
          @open-customer="(id, trigger) => emit('openCustomer', id, trigger)"
        />
      </ul>
      <OperationsScreenState
        v-else
        :icon="USER_ASSETS.empty"
        :title="emptyMessage.title"
        :description="emptyMessage.description"
        announce
      />
    </div>
    <button
      v-if="employeesSelected && !props.readFailure"
      class="users-content__floating"
      type="button"
      aria-label="Добавить пользователя"
      @click="requestCreate"
    >
      <img :src="USER_ASSETS.plusMobile" alt="" />
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import OperationsInput from "../../../shared/ui/operations/OperationsInput.vue";
import OperationsTabs from "../../../shared/ui/operations/OperationsTabs.vue";
import OperationsScreenState from "../../../shared/ui/operations/OperationsScreenState.vue";
import OperationsSkeleton from "../../../shared/ui/operations/OperationsSkeleton.vue";
import { SKELETON_SHAPES } from "../../../shared/ui/operations/OperationsSkeleton.constants";
import OperationsPageHeader from "../../../shared/ui/operations/OperationsPageHeader.vue";
import { USER_ASSETS, USERS_FILTERS, USERS_TABS } from "./Users.constants";
import UserRow from "./UserRow.vue";
import CustomerRow from "./CustomerRow.vue";
import type {
  UsersContentProps,
  UsersContentEmits,
  UsersContentHandle,
} from "./UsersContent.types";

const props = defineProps<UsersContentProps>();
const emit = defineEmits<UsersContentEmits>();
const directory = useTemplateRef<globalThis.HTMLElement>("directory");

defineExpose<UsersContentHandle>({ focusDirectory });

const employeesSelected = computed(() => props.tab === "employees");
const hasEmployees = computed(
  () => employeesSelected.value && props.employees.length > 0,
);
const hasCustomers = computed(
  () => !employeesSelected.value && props.customers.length > 0,
);
const loadingMessage = computed(() =>
  employeesSelected.value ? "Загрузка сотрудников" : "Загрузка клиентов",
);
const readFailureDescription = computed(() =>
  employeesSelected.value
    ? "Не удалось загрузить сотрудников. Попробуйте ещё раз."
    : "Не удалось загрузить клиентов. Попробуйте ещё раз.",
);

const emptyMessage = computed(() => {
  if (props.query.trim().length > 0) {
    return {
      title: "Никого не нашли",
      description: "Измените имя или номер в поиске",
    };
  }

  return {
    title: employeesSelected.value ? "Сотрудников нет" : "Клиентов нет",
    description: employeesSelected.value
      ? "Они появятся после добавления"
      : "Они появятся после регистрации",
  };
});

function focusDirectory() {
  directory.value?.focus();
}

function requestCreate(event: globalThis.MouseEvent) {
  const trigger = event.currentTarget;

  if (trigger instanceof globalThis.HTMLButtonElement) {
    emit("create", trigger);
  }
}

function selectTab(value: string) {
  const option = USERS_TABS.find((tab) => tab.id === value);

  if (option) {
    emit("update:tab", option.id);
  }
}

function selectFilter(value: string) {
  const option = USERS_FILTERS.find((filter) => filter.id === value);

  if (option) {
    emit("update:filter", option.id);
  }
}
</script>

<style scoped>
/* Локальная геометрия списка, типографика и мобильная компоновка сохраняют
   исходные размеры: в теме нет шкал отступов, текста и порогов ширины. */
.users-content {
  width: 100%;
  max-width: 720px;
  min-width: 0;
  margin-inline: auto;
  padding: 24px;
  color: var(--color-foreground);
  font-family: Inter, sans-serif;
}
@media (min-width: 768px) {
  .users-content__header {
    padding-bottom: 16px;
  }
}
.users-content__add {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font:
    500 13px/19.5px Inter,
    sans-serif;
  cursor: pointer;
}
.users-content__search {
  padding-bottom: 12px;
}
.users-content__results {
  padding-top: 16px;
}
.users-content__list {
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}
.users-content__floating {
  display: none;
}
@media (max-width: 767px) {
  .users-content {
    min-height: 100%;
    max-width: none;
    padding: 0 0 96px;
    background: var(--color-background);
  }
  .users-content__header {
    position: sticky;
    z-index: 1;
    top: 0;
  }
  .users-content__add {
    display: none;
  }
  .users-content__search {
    padding: 16px 16px 12px;
  }
  .users-content__identity-tabs,
  .users-content__filters {
    padding-inline: 16px;
  }
  .users-content__filters {
    flex-wrap: wrap;
  }
  .users-content__results {
    padding: 16px 16px 0;
  }
  .users-content__floating {
    position: fixed;
    z-index: 3;
    right: 16px;
    bottom: calc(76px + env(safe-area-inset-bottom));
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    padding: 0;
    border: 0;
    border-radius: 24px;
    background: var(--color-primary);
    box-shadow:
      0 4px 6px -4px rgb(0 0 0 / 10%),
      0 10px 15px -3px rgb(0 0 0 / 10%);
    cursor: pointer;
  }
}
</style>
