import { isCurrentUserProfile } from "./auth.api.profile";
import { bearerHeaders } from "./client";
import type { ApiRequestClient } from "./client.types";
import { customerRegistrationPath } from "./customer-registration.api.constants";
import type { CompleteCustomerRegistration } from "./customer-registration.api.types";

export function createCustomerRegistrationApi(
  client: ApiRequestClient,
): CompleteCustomerRegistration {
  return (accessToken, name) =>
    client.request(customerRegistrationPath, isCurrentUserProfile, {
      method: "POST",
      expectedStatus: 200,
      headers: bearerHeaders(accessToken),
      body: { name },
    });
}
