<template>
  <UiEmptyState
    message="Страница не найдена"
    @continue-shopping="router.replace(routePaths.home)"
  >
    <template #icon><FileQuestion /></template>
  </UiEmptyState>
</template>

<script setup lang="ts">
import { FileQuestion } from "lucide-vue-next";
import { useRouter } from "vue-router";
import { routePaths } from "@/shared/config/customer-routes.constants";
import UiEmptyState from "@/shared/ui/customer/empty-state/UiEmptyState.vue";

const router = useRouter();
</script>
