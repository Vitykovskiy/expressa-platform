<template>
  <section class="guide" aria-labelledby="install-guide-title">
    <header class="guide__header">
      <InstallBrowserIcon :browser="guide.browser" />
      <span>{{ browserNames[guide.browser] }} · {{ guide.device }}</span>
      <UiIconBtn
        class="guide__close"
        aria-label="Закрыть инструкцию"
        @click="emit('close')"
      >
        <X :size="18" aria-hidden="true" />
      </UiIconBtn>
    </header>

    <div :key="title" class="guide__body">
      <h2 id="install-guide-title" ref="heading" tabindex="-1">{{ title }}</h2>
      <InstallGuideIllustration :example="example" />

      <template v-if="telegram">
        <template v-if="help">
          <ol>
            <li>Вернитесь к посту в Telegram.</li>
            <li>
              Нажмите и удерживайте ссылку на «Экспрессу». Выберите браузер.
            </li>
          </ol>
          <p>
            Если выбора нет, скопируйте ссылку и вставьте её в адресную строку
            браузера.
          </p>
          <CopyMenuLink />
        </template>
        <template v-else>
          <ol>
            <li>
              В Telegram нажмите на <strong>три точки</strong>&nbsp;<component
                :is="dots"
                aria-hidden="true"
              />.
            </li>
            <li v-if="ios">
              Выберите <strong>«Открыть в…»</strong> с названием вашего
              браузера.
            </li>
            <li v-else>
              Нажмите <strong>«Открыть в…»</strong> и выберите браузер, если
              появится список.
            </li>
          </ol>
          <p>
            Если в браузере можно установить «Экспрессу», в меню появится
            подсказка.
          </p>
        </template>
      </template>
      <ol v-else-if="help">
        <li>
          Откройте <Share aria-hidden="true" /> <strong>«Поделиться»</strong> и
          прокрутите список до конца.
        </li>
        <li>Нажмите <strong>«Редактировать действия»</strong>.</li>
        <li>
          Добавьте <strong>На экран «Домой»</strong> и вернитесь к списку
          действий.
        </li>
      </ol>
      <ol v-else-if="ios">
        <li>
          Нажмите <Share aria-hidden="true" /> <strong>«Поделиться»</strong>
          {{ shareLocation }}.
        </li>
        <li>
          Выберите <SquarePlus aria-hidden="true" />&nbsp;<strong>{{
            homeScreen
          }}</strong
          >.
        </li>
        <li>
          Включите <strong>«Открыть как веб-приложение»</strong>, если есть
          такой пункт. Нажмите <strong>«Добавить»</strong>.
        </li>
      </ol>
      <ol v-else-if="guide.browser === 'firefox'">
        <li>
          Откройте меню <EllipsisVertical aria-hidden="true" /> в Firefox.
        </li>
        <li>Выберите <strong>«Установить»</strong>.</li>
        <li>
          Нажмите <strong>«Добавить автоматически»</strong> или перетащите
          значок на домашний экран.
        </li>
      </ol>
      <ol v-else-if="guide.browser === 'samsung'">
        <li>
          Найдите <strong>значок установки</strong> на панели Samsung Internet.
        </li>
        <li>Нажмите его и подтвердите установку.</li>
        <li>
          Найдите <strong>«Экспрессу»</strong> на экране приложений телефона.
        </li>
      </ol>
      <ol v-else>
        <li>
          Нажмите на <strong>три точки</strong>
          <EllipsisVertical aria-hidden="true" /> рядом с адресной строкой.
        </li>
        <li>
          Выберите <strong>«Установить и создать ярлык»</strong> или
          <strong>«Добавить на главный экран»</strong>.
        </li>
        <li>Выберите <strong>«Установить»</strong> и подтвердите установку.</li>
      </ol>

      <UiBtn v-if="helpLabel" class="guide__help" @click="toggleHelp">
        {{ helpLabel }}
        <ChevronRight aria-hidden="true" :size="18" />
      </UiBtn>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  EllipsisVertical,
  ExternalLink,
  House,
  PanelTop,
  Pointer,
  Share,
  SquareMenu,
  SquarePlus,
  X,
} from "lucide-vue-next";
import UiBtn from "@/shared/ui/customer/btn/UiBtn.vue";
import UiIconBtn from "@/shared/ui/customer/icon-btn/UiIconBtn.vue";
import CopyMenuLink from "./CopyMenuLink.vue";
import InstallBrowserIcon from "./InstallBrowserIcon.vue";
import InstallGuideIllustration from "./InstallGuideIllustration.vue";
import { browserNames } from "./install-hint.constants";
import type { InstallGuide, ToolbarExample } from "./install-hint.types";

const { guide } = defineProps<{ guide: InstallGuide }>();
const emit = defineEmits<{ close: [] }>();
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const help = ref(false);
const telegram = guide.browser === "telegram";
const safari = guide.browser === "safari";
const ios = guide.device !== "Android";
const dots = ios ? Ellipsis : EllipsisVertical;
const shareLocation = safari
  ? "на панели или в меню Safari"
  : "у адресной строки";
const homeScreen =
  guide.browser === "chrome" ? "Добавить на главный экран" : "На экран «Домой»";

const title = computed(() => {
  if (telegram) {
    return help.value ? "Откройте ссылку из поста" : "Откройте в браузере";
  }

  if (help.value) {
    return "Добавьте действие в Safari";
  }

  return ios ? "Добавьте на экран «Домой»" : "Установите «Экспрессу»";
});

const helpLabel = computed(() => {
  if (help.value) {
    return "Вернуться к инструкции";
  }

  if (telegram) {
    return "Нет такого пункта";
  }

  return safari ? "Не вижу такого пункта" : null;
});

const example = computed<ToolbarExample>(() => {
  if (help.value) {
    return telegram
      ? { leading: ExternalLink, target: Pointer, caption: "Ссылка на меню" }
      : { leading: SquareMenu, target: SquarePlus, caption: homeScreen };
  }

  const caption = "Экспресса";

  if (telegram) {
    return { leading: X, target: dots, caption };
  }

  if (ios) {
    return {
      leading: safari ? SquareMenu : ChevronLeft,
      target: Share,
      caption,
    };
  }

  return {
    leading: guide.browser === "firefox" ? PanelTop : House,
    target: guide.browser === "samsung" ? Download : EllipsisVertical,
    caption,
  };
});

async function toggleHelp(): Promise<void> {
  help.value = !help.value;
  await nextTick();
  heading.value?.focus({ preventScroll: true });
}
</script>

<style scoped>
.guide {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: var(--customer-space-6) var(--customer-space-11)
    max(var(--customer-space-9), env(safe-area-inset-bottom));
  border-radius: var(--customer-radius-xl) var(--customer-radius-xl) 0 0;
  color: var(--customer-text-account);
  background: var(--customer-surface);
  box-shadow: var(--customer-shadow-floating);
  font-size: var(--customer-font-size-md);
  overflow-wrap: anywhere;
}
.guide::before {
  content: "";
  flex: none;
  width: var(--customer-size-control-md);
  height: var(--customer-space-3);
  margin: 0 auto var(--customer-space-3);
  background: var(--customer-border-account);
  border-radius: var(--customer-radius-pill);
}
.guide__header {
  display: flex;
  align-items: center;
  flex: none;
  gap: var(--customer-space-5);
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-bold);
}
.guide__close {
  margin-left: auto;
  margin-right: calc(-1 * var(--customer-space-4));
  background: radial-gradient(
    circle,
    var(--customer-surface-account-preference) 53%,
    transparent 54%
  );
  border: 0;
  color: var(--customer-text-on-surface);
}
.guide__close:hover:not(:disabled) {
  color: var(--customer-text);
}
.guide__body {
  display: grid;
  grid-auto-rows: max-content;
  gap: var(--customer-space-8);
  overflow-y: auto;
  padding-block: var(--customer-space-5);
}
.guide h2 {
  margin: 0;
  font-size: var(--customer-font-size-5xl);
  font-weight: var(--customer-font-weight-extrabold);
  line-height: var(--customer-line-height-compact);
  letter-spacing: var(--customer-letter-spacing-tight);
  text-wrap: balance;
}
.guide ol {
  display: grid;
  gap: var(--customer-space-8);
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.guide li {
  position: relative;
  padding-left: var(--customer-size-control-md);
  line-height: 1.4;
  counter-increment: step;
}
.guide li::before {
  content: counter(step);
  position: absolute;
  top: 0;
  left: 0;
  display: grid;
  place-items: center;
  width: var(--customer-space-13);
  height: var(--customer-space-13);
  border-radius: var(--customer-radius-round);
  background: var(--customer-surface-account-preference);
  color: var(--customer-color-blue-600);
  font-size: var(--customer-font-size-sm);
  font-weight: var(--customer-font-weight-extrabold);
}
.guide li svg {
  width: var(--customer-size-icon-sm);
  height: var(--customer-size-icon-sm);
  vertical-align: text-bottom;
  color: var(--customer-color-blue-600);
}
.guide strong {
  font-weight: var(--customer-font-weight-extrabold);
}
.guide p {
  margin: 0;
  color: var(--customer-color-text-secondary-on-surface);
  font-size: var(--customer-font-size-body);
}
.guide__help {
  justify-content: space-between;
  border-radius: 0;
  border-top: 1px solid var(--customer-border-account);
  padding-top: var(--customer-space-5);
  text-align: left;
  font-weight: var(--customer-font-weight-extrabold);
  font-size: var(--customer-font-size-body);
  color: var(--customer-color-blue-600);
}
</style>
