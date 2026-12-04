<template>
  <v-chip
    v-bind="$attrs"
    class="ui-badge"
    color="info"
    size="small"
    variant="tonal"
  >
    <slot />
  </v-chip>
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false });

defineSlots<{
  default(): unknown;
}>();
</script>

<style scoped lang="scss">
.ui-badge {
  max-width: 100%;
}
</style>
