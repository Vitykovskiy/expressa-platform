export const deliveryEnvironments = [
  "local",
  "development",
  "staging",
  "production",
] as const;
export const developmentEnvironments = ["local", "development"] as const;
export const phonePattern = /^\+7\d{10}$/;
export const bootstrapAdminSlots = [
  { name: "ADMIN_1_NAME", phone: "ADMIN_1_PHONE" },
  { name: "ADMIN_2_NAME", phone: "ADMIN_2_PHONE" },
] as const;
export const localEnvironment = "local";
export const smsPilotProvider = "smspilot";
export const smsPilotEmulatorApiKey =
  "XXXXXXXXXXXXYYYYYYYYYYYYZZZZZZZZXXXXXXXXXXXXYYYYYYYYYYYYZZZZZZZZ";
