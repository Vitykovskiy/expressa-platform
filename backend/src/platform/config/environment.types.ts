import type { deliveryEnvironments } from "./environment.constants";

export type DeliveryEnvironment = (typeof deliveryEnvironments)[number];

export type BootstrapAdministrator = {
  name: string | null;
  phone: string;
};
