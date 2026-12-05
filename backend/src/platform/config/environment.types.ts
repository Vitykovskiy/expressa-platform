import type { deliveryEnvironments } from "./environment.constants";

export type DeliveryEnvironment = (typeof deliveryEnvironments)[number];

export type BootstrapAdministrator = {
  name: string | null;
  phone: string;
};

export type ValidatedEnvironment = {
  nodeEnvironment: DeliveryEnvironment;
  administrators: readonly BootstrapAdministrator[];
  stagingOtpAllowlist: ReadonlySet<string> | undefined;
};
