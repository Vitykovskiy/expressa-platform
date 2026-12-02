import {
  BOOTSTRAP_FAILURE,
  ROUTER_OVERLAY_DEFAULTS,
  LIGHT_THEME_COLORS,
} from "./bootstrap.constants";
import { computed, createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import { createPinia } from "pinia";
import { createVuetify } from "vuetify";
import { VApp } from "vuetify/components/VApp";
import { useOperationNoticeStore } from "../shared/ui/SourceToast/operation-notice.store";
import "vuetify/styles";
import "./styles.css";

// Историей владеет Vue Router: Back не закрывает редактор и не отменяет переход.

export async function mountBackoffice() {
  const pinia = createPinia();
  const notice = useOperationNoticeStore(pinia);

  // Меню и уведомление диалога должны находиться в одной области фокуса и слоёв.
  const menuTarget = computed(() => notice.activeDialog ?? false);
  const vuetify = createVuetify({
    defaults: {
      ...ROUTER_OVERLAY_DEFAULTS,
      VMenu: { ...ROUTER_OVERLAY_DEFAULTS.VMenu, attach: menuTarget },
    },
    components: { VApp },
    theme: {
      defaultTheme: "expressaLight",
      themes: { expressaLight: { dark: false, colors: LIGHT_THEME_COLORS } },
    },
  });

  const app = createApp(App).use(pinia).use(vuetify).use(router);

  try {
    await router.isReady();
    app.mount("#app");
  } catch {
    const root = globalThis.document.getElementById("app");

    root?.replaceChildren(
      globalThis.document.createTextNode(BOOTSTRAP_FAILURE),
    );
  }
}
