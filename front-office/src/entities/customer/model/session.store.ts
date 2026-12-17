import { defineStore } from "pinia";

import { useCartStore } from "@/entities/customer/model/cart.store";
import { useOrderNotificationsStore } from "@/entities/customer/model/order-notifications.store";
import { ApiError } from "@/shared/api/client";
import { networkErrorCode } from "@/shared/api/client.constants";
import { authStatuses } from "@/shared/api/auth.api.constants";
import { isCurrentUserProfile } from "@/shared/api/auth.api.profile";
import { normalizeOtpPhone } from "@/shared/lib/otp-phone";
import type {
  AccessSession,
  CurrentUserProfile,
} from "@/shared/api/auth.api.types";
import type { CompleteCustomerRegistration } from "@/shared/api/customer-registration.api.types";
import {
  anonymousSessionState,
  initialSessionState,
  sessionErrorCodes,
  sessionMessages,
  sessionStatuses,
} from "./session.store.constants";
import { getSessionDependencies } from "./session.store.dependencies";
import type {
  CustomerSessionProfile,
  OtpRequestState,
  ProtectedReadLiveness,
  ProtectedReadRecoveryStart,
  SessionState,
} from "./session.store.types";

const logoutPromises = new WeakMap<object, Promise<void>>();
const authenticationRequests = new WeakMap<object, Promise<AccessSession>>();

export const useSessionStore = defineStore("session", {
  state: (): SessionState => ({ ...initialSessionState }),
  getters: {
    otpExpiresAt(state): number | null {
      return getOtpRequest(state, state.pendingPhone ?? "")?.expiresAt ?? null;
    },
    otpDeliveryUnconfirmed(state): boolean {
      return (
        getOtpRequest(state, state.pendingPhone ?? "")?.deliveryUnconfirmed ===
        true
      );
    },
    needsCustomerRegistration(): boolean {
      return this.currentProfile?.registered === false;
    },
    currentProfile(state): CustomerSessionProfile | null {
      if (state.status !== sessionStatuses.authenticated) {
        return null;
      }

      if (state.currentUser === null) {
        throw new Error(sessionMessages.operationFailed);
      }

      return state.currentUser;
    },
  },
  actions: {
    async completeRegistration(
      name: string,
      complete: CompleteCustomerRegistration,
      onSessionRejected: () => void,
    ): Promise<boolean> {
      if (this.registrationPending || logoutPromises.has(this)) {
        return false;
      }

      const user = this.currentProfile;
      const accessToken = this.accessToken;

      if (user === null || accessToken === null) {
        throw new Error(sessionMessages.completeRegistration);
      }

      if (user.registered) {
        return true;
      }

      const generation = this.generation;

      this.registrationPending = true;
      try {
        const registered = await complete(accessToken, name);

        if (
          !this.ownsProtectedRead(generation, user.id) ||
          this.accessToken !== accessToken
        ) {
          return false;
        }

        if (
          !isCurrentUserProfile(registered) ||
          registered.id !== user.id ||
          registered.context !== "customer" ||
          registered.phoneE164 !== user.phoneE164 ||
          registered.name === null ||
          registered.customer === null ||
          (user.name !== null && registered.name !== user.name)
        ) {
          throw new Error(sessionMessages.completeRegistration);
        }

        this.currentUser = toCustomerSessionProfile(registered);

        return true;
      } catch (error) {
        if (
          !this.ownsProtectedRead(generation, user.id) ||
          this.accessToken !== accessToken
        ) {
          return false;
        }

        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          this.clear();
          onSessionRejected();
        }

        throw error;
      } finally {
        if (this.ownsProtectedRead(generation, user.id)) {
          this.registrationPending = false;
        }
      }
    },
    async bootstrap(): Promise<void> {
      if (this.restorePromise) {
        return this.restorePromise;
      }

      if (logoutPromises.has(this)) {
        return;
      }

      const restorePromise = this.restore();

      this.restorePromise = restorePromise;

      try {
        await restorePromise;
      } finally {
        if (this.restorePromise === restorePromise) {
          this.restorePromise = null;
        }
      }
    },
    otpResendSeconds(phone: string, now: number): number {
      const request = getOtpRequest(this, phone);

      return request
        ? Math.max(0, Math.ceil((request.cooldownUntil - now) / 1000))
        : 0;
    },
    hasUsableOtp(phone: string, now: number): boolean {
      const expiresAt = getOtpRequest(this, phone)?.expiresAt;

      return expiresAt != null && now < expiresAt;
    },
    canEnterOtp(phone: string, now: number): boolean {
      return (
        getOtpRequest(this, phone)?.deliveryUnconfirmed === true ||
        this.hasUsableOtp(phone, now)
      );
    },
    resumeOtp(phone: string): boolean {
      const now = getSessionDependencies().now();

      if (logoutPromises.has(this) || !this.canEnterOtp(phone, now)) {
        return false;
      }

      this.pendingPhone = phone;

      return true;
    },
    async requestOtp(phone: string): Promise<void> {
      const phoneKey = normalizeOtpPhone(phone);

      if (phoneKey === null || logoutPromises.has(this)) {
        throw new Error(sessionMessages.operationFailed);
      }

      const generation = this.generation;
      const requestId = ++this.otpRequestId;

      this.errorMessage = null;

      try {
        const metadata =
          await getSessionDependencies().authApi.requestOtp(phoneKey);

        if (this.generation !== generation || this.otpRequestId !== requestId) {
          return;
        }

        const requestedAt = getSessionDependencies().now();

        this.pendingPhone = phone;
        this.otpRequests = {
          ...this.otpRequests,
          [phoneKey]: {
            expiresAt: requestedAt + metadata.expiresInSeconds * 1000,
            cooldownUntil: requestedAt + metadata.retryAfterSeconds * 1000,
            deliveryUnconfirmed: false,
          },
        };
      } catch (error) {
        if (this.generation !== generation || this.otpRequestId !== requestId) {
          throw error;
        }

        const previousRequest = this.otpRequests[phoneKey];

        if (
          error instanceof ApiError &&
          error.code === sessionErrorCodes.otpRateLimited &&
          error.retryAfterSeconds !== null
        ) {
          const requestedAt = getSessionDependencies().now();

          this.otpRequests = {
            ...this.otpRequests,
            [phoneKey]: {
              expiresAt: previousRequest?.expiresAt ?? null,
              cooldownUntil: requestedAt + error.retryAfterSeconds * 1000,
              deliveryUnconfirmed:
                previousRequest?.deliveryUnconfirmed ?? false,
            },
          };
        } else if (isOtpDeliveryUnconfirmed(error)) {
          this.otpRequests = {
            ...this.otpRequests,
            [phoneKey]: {
              expiresAt: null,
              cooldownUntil: previousRequest?.cooldownUntil ?? 0,
              deliveryUnconfirmed: true,
            },
          };
        }

        this.errorMessage = getErrorMessage("requestOtp", error);
        throw error;
      }
    },
    async verifyOtp(phone: string, code: string): Promise<void> {
      if (logoutPromises.has(this) || authenticationRequests.has(this)) {
        throw new Error(sessionMessages.operationFailed);
      }

      this.errorMessage = null;
      const generation = ++this.generation;

      this.registrationPending = false;
      this.accessToken = null;
      this.currentUser = null;
      this.status = sessionStatuses.anonymous;

      try {
        const accessSession = await this.requestAccessSession(() =>
          getSessionDependencies().authApi.verifyOtp(phone, code),
        );

        await this.authenticate(accessSession.accessToken, generation);
        if (this.generation !== generation) {
          return;
        }

        this.clearOtpRequest();
      } catch (error) {
        if (this.generation === generation) {
          this.errorMessage = getErrorMessage("verifyOtp", error);
        }

        throw error;
      }
    },
    async logout(): Promise<void> {
      const activeLogout = logoutPromises.get(this);

      if (activeLogout) {
        return activeLogout;
      }

      this.errorMessage = null;
      const logout = this.completeLogout();

      logoutPromises.set(this, logout);

      try {
        await logout;
      } finally {
        logoutPromises.delete(this);
      }
    },
    async completeLogout(): Promise<void> {
      const generation = ++this.generation;

      this.registrationPending = false;
      try {
        // Дождаться ответа с cookie от уже отправленного запроса до отзыва сессии.
        const authentication = authenticationRequests.get(this);

        if (authentication !== undefined) {
          await authentication.catch(() => {
            // Ошибка входа уже принадлежит своему сценарию; logout продолжает отзыв cookie.
          });
        }

        const pushSubscription =
          await useOrderNotificationsStore().readLogoutPushSubscription();

        await getSessionDependencies().authApi.logout(pushSubscription);
      } catch (error) {
        if (this.generation === generation) {
          this.errorMessage = getErrorMessage(null, error);
        }

        throw error;
      }

      this.clear();
      useCartStore().clearAfterLogout();
    },
    clear(): void {
      const generation = this.generation + 1;

      Object.assign(this, anonymousSessionState, { generation });
    },
    async restore(): Promise<void> {
      if (logoutPromises.has(this) || authenticationRequests.has(this)) {
        return;
      }

      const generation = ++this.generation;

      this.registrationPending = false;
      this.status = sessionStatuses.unknown;
      this.errorMessage = null;

      try {
        const accessSession = await this.requestAccessSession(() =>
          getSessionDependencies().authApi.refresh(),
        );

        await this.authenticate(accessSession.accessToken, generation);
      } catch (error) {
        if (this.generation !== generation) {
          return;
        }

        if (isUnauthorized(error)) {
          this.clear();

          return;
        }

        this.errorMessage = getErrorMessage("restore", error);
      }
    },
    async authenticate(accessToken: string, generation: number): Promise<void> {
      if (logoutPromises.has(this)) {
        return;
      }

      const currentUser =
        await getSessionDependencies().authApi.getCurrentUser(accessToken);

      if (this.generation !== generation) {
        return;
      }

      if (currentUser.context !== "customer") {
        this.clear();
        throw new Error(sessionMessages.contextRejected);
      }

      this.accessToken = accessToken;
      this.currentUser = toCustomerSessionProfile(currentUser);
      this.status = sessionStatuses.authenticated;
    },
    async requestAccessSession(
      request: () => Promise<AccessSession>,
    ): Promise<AccessSession> {
      if (logoutPromises.has(this) || authenticationRequests.has(this)) {
        throw new Error(sessionMessages.operationFailed);
      }

      const authentication = request();

      authenticationRequests.set(this, authentication);

      try {
        return await authentication;
      } finally {
        if (authenticationRequests.get(this) === authentication) {
          authenticationRequests.delete(this);
        }
      }
    },
    async readProtected<T>(
      read: (accessToken: string) => Promise<T>,
      isLive: ProtectedReadLiveness = () => true,
      onRecoveryStart: ProtectedReadRecoveryStart = () => {
        // Consumer без отдельного loading-состояния не требует побочного действия.
      },
    ): Promise<T> {
      const accessToken = this.accessToken;
      const accountId = this.currentUser?.id ?? null;
      const generation = this.generation;

      if (accessToken === null) {
        throw new Error(sessionMessages.operationFailed);
      }

      try {
        const result = await read(accessToken);

        if (!isLive() || !this.ownsProtectedRead(generation, accountId)) {
          throw new Error(sessionMessages.restore);
        }

        return result;
      } catch (error) {
        if (!isUnauthorized(error)) {
          throw error;
        }
      }

      const sharesInFlightRefresh =
        this.restorePromise !== null &&
        this.accessToken === accessToken &&
        (this.currentUser?.id ?? null) === accountId;

      if (
        !isLive() ||
        (!this.ownsProtectedRead(generation, accountId) &&
          !sharesInFlightRefresh)
      ) {
        throw new Error(sessionMessages.restore);
      }

      onRecoveryStart();
      await this.bootstrap();
      const refreshedAccessToken = this.accessToken;

      if (
        this.status !== sessionStatuses.authenticated ||
        refreshedAccessToken === null ||
        (this.currentUser?.id ?? null) !== accountId ||
        (this.generation !== generation && this.generation !== generation + 1)
      ) {
        throw new Error(sessionMessages.restore);
      }

      const refreshedGeneration = this.generation;

      try {
        if (!isLive()) {
          throw new Error(sessionMessages.restore);
        }

        const result = await read(refreshedAccessToken);

        if (
          !isLive() ||
          !this.ownsProtectedRead(refreshedGeneration, accountId)
        ) {
          throw new Error(sessionMessages.restore);
        }

        return result;
      } catch (error) {
        if (
          isUnauthorized(error) &&
          this.ownsProtectedRead(refreshedGeneration, accountId)
        ) {
          this.clear();
        }

        throw error;
      }
    },
    ownsProtectedRead(generation: number, accountId: string | null): boolean {
      return (
        this.generation === generation &&
        (this.currentUser?.id ?? null) === accountId
      );
    },
    clearOtpRequest(): void {
      this.otpRequestId += 1;
      this.pendingPhone = null;
      this.otpRequests = {};
    },
  },
});

function toCustomerSessionProfile(
  profile: Extract<CurrentUserProfile, { context: "customer" }>,
): CustomerSessionProfile {
  return {
    id: profile.id,
    phoneE164: profile.phoneE164,
    name: profile.name,
    registered: profile.customer !== null,
  };
}

function getOtpRequest(
  state: SessionState,
  phone: string,
): OtpRequestState | undefined {
  const phoneKey = normalizeOtpPhone(phone);

  return phoneKey === null ? undefined : state.otpRequests[phoneKey];
}

function isOtpDeliveryUnconfirmed(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === networkErrorCode ||
      error.status === authStatuses.requestOtp ||
      (error.status !== null && error.status >= 500))
  );
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

function getErrorMessage(
  operation: "requestOtp" | "restore" | "verifyOtp" | null,
  error: unknown,
): string {
  const code = error instanceof ApiError ? error.code : null;

  if (code === sessionErrorCodes.invalidOtpCode) {
    return sessionMessages.invalidOtpCode;
  }

  if (code === sessionErrorCodes.otpRateLimited) {
    return sessionMessages.otpRateLimited;
  }

  if (code === sessionErrorCodes.expiredOtpCode) {
    return sessionMessages.expiredOtpCode;
  }

  return operation === null
    ? sessionMessages.operationFailed
    : sessionMessages[operation];
}
