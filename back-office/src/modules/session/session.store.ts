import { defineStore } from "pinia";
import { onScopeDispose, readonly, shallowRef } from "vue";
import {
  endSession,
  readIdentity,
  refreshSession,
  verifySession,
} from "./session.api";
import type {
  RefreshSessionOutcome,
  VerifySessionOutcome,
} from "./session.api.types";
import { MILLISECONDS_PER_SECOND } from "./session.constants";
import type {
  LogoutProofSupplier,
  LogoutPushProof,
  SessionIdentity,
  SessionOutcome,
  SessionState,
} from "./session.types";

export const useSessionStore = defineStore("session", () => {
  const state = shallowRef<SessionState>({ kind: "anonymous" });
  // Контроллер обозначает текущую операцию: после invalidate её ответы не меняют сеанс.
  let activeRequest: AbortController | null = null;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;

  function invalidate() {
    const request = activeRequest;

    activeRequest = null;
    request?.abort();
    clearExpiryTimer();
    state.value = { kind: "anonymous" };
  }

  async function establish(
    phone: string,
    code: string,
  ): Promise<SessionOutcome> {
    const controller = beginSessionRequest();

    if (controller === null) {
      return { kind: "cancelled" };
    }

    const outcome = await verifySession(phone, code, controller.signal);

    return establishFromToken(outcome, controller);
  }

  async function restore(): Promise<SessionOutcome> {
    const controller = beginSessionRequest();

    if (controller === null) {
      return { kind: "cancelled" };
    }

    const outcome = await refreshSession(controller.signal);

    return establishFromToken(outcome, controller);
  }

  async function logout(supplyProof?: LogoutProofSupplier): Promise<boolean> {
    const controller = beginSessionRequest();

    if (controller === null) {
      return false;
    }

    let proof: LogoutPushProof | null = null;

    try {
      proof = (await supplyProof?.(controller.signal)) ?? null;
    } catch {
      // Выход сотрудника допускает запрос только с сеансом, если `proof` получить не удалось.
    }

    if (!requestIsActive(controller)) {
      return false;
    }

    const ended = await endSession(controller.signal, proof);

    if (!requestIsActive(controller)) {
      return false;
    }

    activeRequest = null;

    if (ended) {
      invalidate();
    } else {
      state.value = { kind: "uncertain" };
    }

    return ended;
  }

  function clearExpiryTimer() {
    clearTimeout(expiryTimer);
    expiryTimer = undefined;
  }

  function beginSessionRequest(): AbortController | null {
    if (activeRequest !== null) {
      return null;
    }

    const controller = new AbortController();

    activeRequest = controller;
    clearExpiryTimer();
    state.value = { kind: "pending" };

    return requestIsActive(controller) ? controller : null;
  }

  function requestIsActive(controller: AbortController): boolean {
    return activeRequest === controller && !controller.signal.aborted;
  }

  async function establishFromToken(
    outcome: VerifySessionOutcome | RefreshSessionOutcome,
    controller: AbortController,
  ): Promise<SessionOutcome> {
    if (!requestIsActive(controller)) {
      return { kind: "cancelled" };
    }

    if (outcome.kind !== "token") {
      activeRequest = null;
      state.value = {
        kind: outcome.kind === "uncertain" ? "uncertain" : "anonymous",
      };

      return outcome;
    }

    // Ожидание /me входит в срок токена, поэтому отсчёт начинается до запроса.
    const expiresAt =
      Date.now() + outcome.expiresInSeconds * MILLISECONDS_PER_SECOND;
    const identityOutcome = await readIdentity(
      outcome.accessToken,
      controller.signal,
    );

    if (!requestIsActive(controller)) {
      return { kind: "cancelled" };
    }

    activeRequest = null;

    if (identityOutcome.kind !== "identity") {
      state.value = {
        kind: identityOutcome.kind === "uncertain" ? "uncertain" : "anonymous",
      };

      return identityOutcome;
    }

    return acceptIdentity(
      identityOutcome.identity,
      outcome.accessToken,
      expiresAt,
    );
  }

  function acceptIdentity(
    identity: SessionIdentity,
    accessToken: string,
    expiresAt: number,
  ): SessionOutcome {
    const { id, context, employee } = identity;

    if (context !== "staff" || employee === null || !employee.accessEnabled) {
      state.value = { kind: "denied" };

      return { kind: "denied" };
    }

    const remainingMs = expiresAt - Date.now();

    if (remainingMs <= 0) {
      state.value = { kind: "anonymous" };

      return { kind: "anonymous" };
    }

    expiryTimer = setTimeout(invalidate, remainingMs);
    state.value = {
      kind: "staff",
      session: {
        identity: { id, employee: { role: employee.role } },
        accessToken,
      },
    };

    return { kind: "staff" };
  }

  onScopeDispose(invalidate);

  return { state: readonly(state), establish, restore, invalidate, logout };
});
