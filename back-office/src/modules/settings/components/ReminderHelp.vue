<template>
  <OperationsModal
    :open="open"
    title="Как работают напоминания"
    :width="520"
    @close="emit('close')"
  >
    <div
      class="help"
      role="region"
      aria-label="Правила напоминаний"
      tabindex="0"
    >
      <p>
        Сразу после оформления бариста получает уведомление о новом заказе. Оно
        не входит в лимит напоминаний.
      </p>
      <h3>Когда придёт первое напоминание</h3>
      <p>
        <strong>Заказ ещё не принят.</strong> Время отсчитывается с оформления
        любого заказа.
      </p>
      <p>
        <strong>Принят без точного времени.</strong> Для заказа «Как можно
        скорее» отсчёт начинается с принятия.
      </p>
      <p>
        <strong>Принят ко времени.</strong> Укажите, за сколько минут до начала
        выдачи напомнить о заказе. Если время уже подошло, напомним не раньше
        чем через 30 секунд после принятия.
      </p>
      <h3>Интервал и лимит</h3>
      <p>
        Повторы идут с одним интервалом. Счётчик общий для всего заказа и всех
        устройств. После принятия учитывается и пауза с последнего напоминания.
        Прочерк означает, что лимита нет. Повторы прекращаются, когда заказ
        готов или отменён.
      </p>
      <h3>Критические напоминания</h3>
      <p>
        Они открывают окно в админке. При значении 3 режим «С номера и далее»
        выделит 3-е, 4-е и все следующие напоминания, а «Каждое N-е» — 3-е, 6-е,
        9-е. Значение 0 оставляет только обычные.
      </p>
      <p>
        Например, при первом напоминании через 30 секунд и интервале в минуту
        непринятый заказ станет критическим через 2 минуты 30 секунд, если
        выбран номер 3.
      </p>
    </div>
    <template #actions>
      <OperationsButton label="Понятно" @click="emit('close')" />
    </template>
  </OperationsModal>
</template>

<script setup lang="ts">
import OperationsModal from "../../../shared/ui/operations/OperationsModal.vue";
import OperationsButton from "../../../shared/ui/operations/OperationsButton.vue";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>

<style scoped>
.help {
  display: grid;
  max-height: calc(100dvh - 240px);
  overflow: auto;
  gap: 10px;
  font-size: 14px;
  line-height: 1.45;
}
.help p,
.help h3 {
  margin: 0;
}
.help h3 {
  margin-top: 8px;
  font-size: 16px;
}
</style>
