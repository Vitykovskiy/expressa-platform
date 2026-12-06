import { validateEnvironment } from "../src/platform/config/environment";

export function validateDisposableDatabaseEnvironment(
  environment: NodeJS.ProcessEnv,
  command: string,
): void {
  validateEnvironment(environment);

  if (environment.NODE_ENV !== "local" && environment.NODE_ENV !== "test") {
    throw new Error(`${command} requires a disposable local or test database`);
  }
}
