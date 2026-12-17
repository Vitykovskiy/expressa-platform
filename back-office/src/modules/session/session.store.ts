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
  SessionOutcome,
  SessionState,
  StaffAuthorization,
  StaffSession,
} from "./session.types";

export const useSessionStore = defineStore("session", () => {
  const state = shallowRef<SessionState>({ kind: "anonymous" });
  // Контроллер обозначает текущую операцию: после invalidate её ответы не меняют сеанс.
  let activeRequest: AbortController | null = null;
  let activeRefresh: Promise<string | null> | null = null;

  function invalidate() {
    const request = activeRequest;

    activeRequest = null;
    request?.abort();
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
    const pendingRefresh = activeRefresh;
    const controller = beginSessionRequest();

    if (controller === null) {
      return false;
    }

    // Дожидаемся записи обновлённой cookie, чтобы выйти именно из этого сеанса.
    await pendingRefresh;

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

  function beginSessionRequest(): AbortController | null {
    if (activeRequest !== null) {
      return null;
    }

    const controller = new AbortController();

    activeRequest = controller;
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

    const authorization = await readStaffAuthorization(
      outcome,
      controller.signal,
    );

    if (!requestIsActive(controller)) {
      return { kind: "cancelled" };
    }

    activeRequest = null;

    if (authorization.kind !== "staff") {
      const { kind } = authorization;

      state.value = {
        kind: kind === "denied" || kind === "uncertain" ? kind : "anonymous",
      };

      return authorization;
    }

    const { identity } = authorization;
    let credential = authorization;

    function sessionIsCurrent(): boolean {
      return state.value.kind === "staff" && state.value.session === session;
    }

    async function readAccessToken(
      rejectedToken?: string,
    ): Promise<string | null> {
      if (!sessionIsCurrent()) {
        return null;
      }

      if (activeRefresh !== null) {
        return activeRefresh;
      }

      if (
        credential.accessToken !== rejectedToken &&
        credential.expiresAt > Date.now()
      ) {
        return credential.accessToken;
      }

      const refresh = renewCredential();

      activeRefresh = refresh;

      try {
        return await refresh;
      } finally {
        if (activeRefresh === refresh) {
          activeRefresh = null;
        }
      }
    }

    async function renewCredential(): Promise<string | null> {
      const controller = new AbortController();
      const refreshed = await refreshSession(controller.signal);
      const next = await readStaffAuthorization(refreshed, controller.signal);

      if (!sessionIsCurrent()) {
        return null;
      }

      if (next.kind === "staff") {
        if (
          next.identity.id === identity.id &&
          next.identity.employee.role === identity.employee.role
        ) {
          credential = next;

          return next.accessToken;
        }

        state.value = { kind: "denied" };
      } else if (next.kind === "anonymous" || next.kind === "denied") {
        state.value = next;
      }

      return null;
    }

    const session: StaffSession = { identity, accessToken: readAccessToken };

    state.value = { kind: "staff", session };

    return { kind: "staff" };
  }

  onScopeDispose(invalidate);

  return { state: readonly(state), establish, restore, invalidate, logout };
});

async function readStaffAuthorization(
  outcome: VerifySessionOutcome | RefreshSessionOutcome,
  signal: AbortSignal,
): Promise<StaffAuthorization> {
  if (outcome.kind !== "token") {
    return outcome;
  }

  // Ожидание /me входит в срок токена, поэтому отсчёт начинается до запроса.
  const { accessToken, expiresInSeconds } = outcome;
  const expiresAt = Date.now() + expiresInSeconds * MILLISECONDS_PER_SECOND;
  const result = await readIdentity(accessToken, signal);

  if (result.kind !== "identity") {
    return result;
  }

  const { id, name, context, employee } = result.identity;

  if (context !== "staff" || employee === null || !employee.accessEnabled) {
    return { kind: "denied" };
  }

  if (expiresAt <= Date.now()) {
    return { kind: "uncertain" };
  }

  return {
    kind: "staff",
    identity: { id, name, employee: { role: employee.role } },
    accessToken,
    expiresAt,
  };
}
