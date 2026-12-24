import { createApp } from "vue";
import "vuetify/styles";

import App from "./app/App.vue";
import { installPlugins } from "./app/plugins";
import { registerPwa } from "./app/pwa";
import { router } from "./app/router";
import { provideInstallHint } from "./features/menu/installation/install-hint";
import { createApiClient } from "./shared/api/client";
import { validateEnvironment } from "./shared/config/environment";
import "./styles/main.css";

const environment = validateEnvironment(import.meta.env);
const apiClient = createApiClient(environment.apiBaseUrl);

const app = createApp(App);

provideInstallHint(app);
installPlugins(app, apiClient);
app.use(router);

app.mount("#app");
registerPwa();
