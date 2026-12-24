<template>
  <fieldset ref="container" class="option-group" :aria-label="group.name">
    <p v-if="!addon" class="option-group__label">
      {{ group.name }} <span v-if="missing" class="required">Обязательно</span>
    </p>
    <div
      v-for="(level, depth) in levels"
      :key="level.id"
      class="option-group__buttons"
      :class="{ 'option-group__branch': depth > 0 }"
    >
      <ui-btn
        v-for="choice in level.choices"
        :key="choice.id"
        type="button"
        class="option"
        :class="{
          'option--trigger': choice.folder,
          'option--selected': choice.active,
        }"
        :aria-expanded="choice.folder ? choice.open : undefined"
        :aria-pressed="choice.folder ? undefined : choice.active"
        :aria-description="choice.description"
        :disabled="disabled || choice.blocked"
        @click="choose(choice.id, depth, choice.folder)"
      >
        <span>{{ choice.name }}</span>
        <span v-if="choice.price > 0" class="option__price">
          {{ formatRubles(choice.price) }}
        </span>
        <ChevronDown
          v-if="choice.folder"
          class="option__arrow"
          aria-hidden="true"
          :size="16"
        />
        <X
          v-else-if="choice.active && group.minSelect === 0"
          class="option__clear"
          aria-hidden="true"
          :size="15"
        />
      </ui-btn>
    </div>
  </fieldset>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { ChevronDown, X } from "lucide-vue-next";
import { formatRubles } from "@/entities/customer/model/money";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import { isAddonGroup } from "./product-configuration";
import type { ProductOptionPickerProps } from "./ProductOptionPicker.types";

const props = defineProps<ProductOptionPickerProps>();
const emit = defineEmits<{ select: [id: string] }>();
const path = ref<string[]>([]);
const container = useTemplateRef<HTMLFieldSetElement>("container");
const addon = computed(() => isAddonGroup(props.group));
const missing = computed(() => props.selected.length < props.group.minSelect);
const optionTree = computed(buildOptionTree);
const levels = computed(buildLevels);

function buildOptionTree() {
  const { group } = props;
  const suffix = " " + group.name.trim().toLowerCase();
  const names = new Set(group.options.map((o) => o.name.toLowerCase()));

  function optionLabel(name: string) {
    if (addon.value || !name.toLowerCase().endsWith(suffix)) {
      return name;
    }

    const short = name.slice(0, -suffix.length).trimEnd();

    return short && !names.has(short.toLowerCase()) ? short : name;
  }

  const picker = group.displayMode === "picker" && !group.sections?.length;
  const sections = picker
    ? [{ id: group.id, name: group.name, sortOrder: 0, parentId: null }]
    : (group.sections ?? []);
  const options = group.options.map((o, i) => ({
    ...o,
    name: optionLabel(o.name),
    parentId: picker ? group.id : (o.sectionId ?? null),
    sortOrder: o.sortOrder ?? i,
  }));
  const parent = new Map(sections.map((s) => [s.id, s.parentId]));

  function inside(key: string | null, ancestor: string) {
    let id = key;

    while (id !== null) {
      if (id === ancestor) {
        return true;
      }

      id = parent.get(id) ?? null;
    }

    return false;
  }

  const branches = sections.map((section) => {
    const children = options.filter((o) => inside(o.parentId, section.id));
    const price = children[0]?.priceDelta ?? 0;
    const sharedPrice = children.every((o) => o.priceDelta === price)
      ? price
      : 0;

    return { section, children, sharedPrice };
  });

  return { options, branches };
}

function buildLevels() {
  const { group, selected } = props;
  const { options, branches } = optionTree.value;
  const multiple = group.selectionType === "multiple";
  const atLimit = multiple && selected.length >= group.maxSelect;

  return [null, ...path.value].map((id, depth) => {
    const parentBranch = branches.find((branch) => branch.section.id === id);
    const pricedAbove = !multiple && !!parentBranch?.sharedPrice;
    const direct = options
      .filter((o) => o.parentId === id)
      .map((o) => {
        const active = selected.includes(o.id);

        return {
          ...o,
          active,
          description: undefined,
          folder: false,
          open: false,
          price: pricedAbove ? 0 : o.priceDelta,
          blocked: !o.isAvailable || (!active && atLimit),
        };
      });
    const folders = branches
      .filter(({ section }) => section.parentId === id)
      .flatMap(({ section: s, children, sharedPrice }) => {
        if (!children.length) {
          return [];
        }

        const chosen = children.filter((o) => selected.includes(o.id));
        const open = path.value[depth] === s.id;
        const active = chosen.length > 0 && !open;
        const name = active && chosen.length === 1 ? chosen[0]!.name : s.name;
        const pricedPerOption = open && multiple;
        const price = active
          ? chosen.reduce((sum, o) => sum + o.priceDelta, 0)
          : sharedPrice;

        return [
          {
            ...s,
            active,
            price: pricedAbove || pricedPerOption ? 0 : price,
            name,
            open,
            description: name === s.name ? undefined : s.name,
            folder: true,
            blocked: !children.some((o) => o.isAvailable),
          },
        ];
      });

    return {
      id: id ?? "root",
      choices: [...direct, ...folders].sort(
        (a, b) => a.sortOrder - b.sortOrder,
      ),
    };
  });
}

async function choose(id: string, depth: number, folder: boolean) {
  if (!folder) {
    emit("select", id);
    if (props.group.selectionType === "single") {
      path.value = [];
    }

    return;
  }

  path.value =
    path.value[depth] === id
      ? path.value.slice(0, depth)
      : [...path.value.slice(0, depth), id];
  await nextTick();
  container.value?.scrollIntoView({ block: "nearest" });
}
</script>
<style scoped>
.required {
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
  opacity: 0.86;
  margin-left: 6px;
}

.option-group {
  min-width: 0;
  max-width: 100%;
  border: 0;
  margin: 0;
  padding: 0;
  scroll-margin-block: var(--customer-space-9);
}
.option-group__label {
  margin: 0 0 var(--product-label-gap);
  padding: 0;
  font-size: var(--customer-font-size-md);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-label);
  overflow-wrap: anywhere;
}
.option-group__buttons {
  --option-gap: var(--customer-space-5);
  display: flex;
  flex-wrap: wrap;
  gap: var(--option-gap);
}
.option-group__branch {
  margin-top: var(--option-gap);
}
.option {
  max-width: 100%;
  padding: var(--customer-space-5) var(--customer-space-8);
  gap: var(--customer-space-4);
  color: var(--customer-text);
  background: var(--customer-color-surface-subtle);
  border-radius: var(--customer-radius-md);
  font-size: var(--customer-font-size-body);
  font-weight: var(--customer-font-weight-extrabold);
  overflow-wrap: anywhere;
  text-align: left;
  transition: var(--customer-transition-surface);
}
.option:active:not(:disabled) {
  transform: var(--customer-transform-press);
}
.option--selected,
.option[aria-pressed="true"] {
  color: var(--customer-background);
  background: var(--customer-surface);
}
.option__price {
  font-weight: var(--customer-font-weight-semibold);
  white-space: nowrap;
}
.option__arrow,
.option__clear {
  flex: none;
}
.option--trigger[aria-expanded="true"] {
  box-shadow: inset 0 0 0 1px var(--customer-color-white-55);
}
.option--trigger[aria-expanded="true"] .option__arrow {
  transform: rotate(180deg);
}
@media (max-width: 33rem) {
  .option-group__branch:not(:has(.option__price)) {
    /* На узком экране варианты группы переносятся попарно. */
    max-width: min(100%, 16rem);
  }
}
@media (max-width: 389px) {
  .option-group__buttons {
    --option-gap: var(--customer-space-4);
  }
  .option {
    padding-inline: var(--customer-space-6);
    gap: var(--customer-space-3);
  }
}
@media (max-width: 359px) {
  .option-group__buttons {
    --option-gap: var(--customer-space-3);
  }
  .option {
    padding-inline: var(--customer-space-5);
    font-size: var(--customer-font-size-sm);
  }
}
@media (max-height: 40rem) {
  .option-group {
    scroll-margin-block: var(--customer-space-4);
  }
}
</style>
