<template>
  <div class="level" :class="{ deep: props.depth >= 3 }">
    <div
      v-for="node in children"
      :key="node.key"
      :class="{ branch: node.kind === 'section' }"
      :role="node.kind === 'section' ? 'group' : undefined"
      :aria-label="
        node.kind === 'section' ? node.name || 'Новая группа' : undefined
      "
    >
      <slot :node="node" />
      <OptionTreeLevel
        v-if="node.kind === 'section'"
        :groups="props.groups"
        :parent="node"
        :depth="props.depth + 1"
        :disabled="props.disabled"
        @add="forwardAdd"
      >
        <template #default="item">
          <slot :node="item.node" />
        </template>
      </OptionTreeLevel>
    </div>
    <OptionTreeActions
      v-if="props.parent"
      :parent="props.parent"
      :disabled="props.disabled"
      @add="forwardAdd"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import OptionTreeActions from "./OptionTreeActions.vue";
import type { VNode } from "vue";
import type { OptionNode } from "../option-tree.types";
import type {
  OptionTreeLevelProps,
  OptionTreeLevelEmits,
} from "./OptionTreeLevel.types";

const props = defineProps<OptionTreeLevelProps>();
const emit = defineEmits<OptionTreeLevelEmits>();

defineSlots<{ default: (item: { node: OptionNode }) => VNode[] }>();
const children = computed(
  () => props.groups.get(props.parent?.key ?? null) ?? [],
);

function forwardAdd(kind: OptionNode["kind"], parentId: string | null) {
  emit("add", kind, parentId);
}
</script>
<style scoped>
.level {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.branch {
  --group-step: 16px;
  padding-block: 10px;
  border-radius: 14px;
  background: var(--catalog-tint);
  box-shadow: inset 0 0 0 1px var(--catalog-stroke);
}
.branch > .level {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--catalog-stroke);
}
.branch .branch {
  margin-left: var(--group-step);
  background: var(--color-surface);
}
.deep > .branch {
  margin-left: 0;
  background: var(--catalog-tint);
}
@media (max-width: 550px) {
  .branch {
    --group-step: 6px;
  }
}
</style>
