import { defineStore } from "pinia";

import { useCartStore } from "@/entities/customer/model/cart.store";
import { readLogoutPushSubscription } from "./browser-push-subscription";
import { ApiError } from "@/shared/api/client";
import { networkErrorCode } from "@/shared/api/client.constants";
import { authStatuses } from "@/shared/api/auth.api.constants";
import { isCurrentUserProfile } from "@/shared/api/auth.api.profile";
import { normalizeOtpPhone } from "@/shared/lib/otp-phone";
import type {
  AccessSession,
  CurrentUserProfile,
  OtpIntent,
} from "@/shared/api/auth.api.types";
import type { CompleteCustomerRegistration } from "@/shared/api/customer-registration.api.types";
import {
  anonymousSessionState,
  initialSessionState,
  sessionErrorCodes,
  sessionMessages,
  sessionStatuses,
} from "./session.store.constants";
import type {
  CustomerSessionProfile,
  OtpRequestState,
  ProtectedReadLiveness,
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
    otpDeliveryUnconfirmed(): boolean {
      return (
        this.currentOtp?.delivery === "unconfirmed" &&
        this.currentOtp.expiresAt === null
      );
    },
    currentOtp(state): OtpRequestState | undefined {
      return getOtpRequest(state, state.pendingPhone ?? "");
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
    completeRegistration(
      name: string,
      complete: CompleteCustomerRegistration,
      isLive: ProtectedReadLiveness,
    ): Promise<boolean> {
      return this.saveCustomerName("register", name, complete, isLive);
    },
    updateName(name: string, isLive: ProtectedReadLiveness): Promise<boolean> {
      return this.saveCustomerName(
        "rename",
        name.trim(),
        this.$api.auth.updateName,
        isLive,
      );
    },
    async saveCustomerName(
      operation: "register" | "rename",
      name: string,
      save: CompleteCustomerRegistration,
      isLive: ProtectedReadLiveness,
    ): Promise<boolean> {
      if (this.registrationPending || logoutPromises.has(this)) {
        return false;
      }

      const user = this.currentProfile;

      if (
        user === null ||
        this.accessToken === null ||
        !name.trim() ||
        (operation === "rename" && !user.registered)
      ) {
        throw new Error(sessionMessages.completeRegistration);
      }

      if (user.registered && operation === "register") {
        return true;
      }

      const generation = this.generation;

      this.registrationPending = true;
      let accessToken: string | null = null;

      try {
        accessToken = await this.requireAccessToken();
        if (!isLive() || !this.ownsProtectedRead(generation, user.id)) {
          return false;
        }

        const registered = await save(accessToken, name);

        if (!this.ownsProtectedRead(generation, user.id)) {
          return false;
        }

        if (
          !isCurrentUserProfile(registered) ||
          registered.id !== user.id ||
          registered.context !== "customer" ||
          registered.phoneE164 !== user.phoneE164 ||
          registered.name === null ||
          registered.customer === null ||
          (operation === "rename"
            ? registered.name !== name
            : user.name !== null && registered.name !== user.name)
        ) {
          throw new Error(sessionMessages.completeRegistration);
        }

        this.currentUser = toCustomerSessionProfile(registered);

        return true;
      } catch (error) {
        if (
          accessToken !== null &&
          isUnauthorized(error) &&
          this.ownsProtectedRead(generation, user.id)
        ) {
          try {
            await this.requireAccessToken(accessToken);
          } catch {
            // Ошибка сохранения уже обрабатывается формой.
          }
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
      const request = getOtpRequest(this, phone);

      return request?.expiresAt === null
        ? request.delivery === "unconfirmed"
        : this.hasUsableOtp(phone, now);
    },
    resumeOtp(phone: string): boolean {
      const now = Date.now();

      if (logoutPromises.has(this) || !this.canEnterOtp(phone, now)) {
        return false;
      }

      this.pendingPhone = phone;

      return true;
    },
    async requestOtp(phone: string, intent: OtpIntent): Promise<void> {
      const phoneKey = normalizeOtpPhone(phone);

      if (phoneKey === null || logoutPromises.has(this)) {
        throw new Error(sessionMessages.operationFailed);
      }

      const generation = this.generation;
      const requestId = ++this.otpRequestId;

      this.errorMessage = null;

      try {
        const metadata = await this.$api.auth.requestOtp(phoneKey, intent);

        if (this.generation !== generation || this.otpRequestId !== requestId) {
          return;
        }

        const requestedAt = Date.now();

        this.pendingPhone = phone;
        this.otpRequests = {
          ...this.otpRequests,
          [phoneKey]: {
            expiresAt: requestedAt + metadata.expiresInSeconds * 1000,
            cooldownUntil: requestedAt + metadata.retryAfterSeconds * 1000,
            delivery: metadata.delivery,
            reused: metadata.reused,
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
          const requestedAt = Date.now();

          this.otpRequests = {
            ...this.otpRequests,
            [phoneKey]: {
              expiresAt: null,
              cooldownUntil: requestedAt + error.retryAfterSeconds * 1000,
              delivery: null,
              reused: false,
            },
          };
        } else if (isOtpDeliveryUnconfirmed(error)) {
          this.otpRequests = {
            ...this.otpRequests,
            [phoneKey]: {
              expiresAt: null,
              cooldownUntil: previousRequest?.cooldownUntil ?? 0,
              delivery: "unconfirmed",
              reused: false,
            },
          };
        }

        if (error instanceof ApiError && error.status === 503) {
          delete this.otpRequests[phoneKey];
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
      this.accessTokenExpiresAt = 0;
      this.currentUser = null;
      this.status = sessionStatuses.anonymous;

      try {
        const accessSession = await this.requestAccessSession(() =>
          this.$api.auth.verifyOtp(phone, code),
        );

        await this.authenticate(accessSession, generation);
        if (this.generation !== generation) {
          return;
        }

        this.clearOtpRequest();
      } catch (error) {
        if (this.generation === generation) {
          const request = getOtpRequest(this, phone);

          if (
            request &&
            error instanceof ApiError &&
            error.code === sessionErrorCodes.expiredOtpCode
          ) {
            // Сервер закрыл ввод кода. Ожидание новой отправки может быть дольше срока кода.
            request.expiresAt = null;
            request.delivery = null;
            request.reused = false;
          }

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

        const pushSubscription = await readLogoutPushSubscription();

        await this.$api.auth.logout(pushSubscription);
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

      const generation = this.generation;

      this.errorMessage = null;

      try {
        const accessSession = await this.requestAccessSession(() =>
          this.$api.auth.refresh(),
        );

        await this.authenticate(accessSession, generation);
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
    async authenticate(
      session: AccessSession,
      generation: number,
    ): Promise<void> {
      if (logoutPromises.has(this)) {
        return;
      }

      const expiresAt = Date.now() + session.expiresInSeconds * 1000;
      const previous = this.currentUser;
      const currentUser = await this.$api.auth.getCurrentUser(
        session.accessToken,
      );

      if (this.generation !== generation) {
        return;
      }

      const activeProfile = this.currentUser;

      if (
        currentUser.context !== "customer" ||
        (activeProfile !== null && activeProfile.id !== currentUser.id)
      ) {
        this.clear();
        throw new Error(sessionMessages.contextRejected);
      }

      this.accessToken = session.accessToken;
      this.accessTokenExpiresAt = expiresAt;
      // Сохранение имени могло завершиться после начала чтения /me.
      const completedDuringRefresh =
        activeProfile !== previous && activeProfile?.registered === true;

      if (!completedDuringRefresh) {
        this.currentUser = toCustomerSessionProfile(currentUser);
      }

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
    async requireAccessToken(rejectedToken?: string): Promise<string> {
      const accountId = this.currentUser?.id ?? null;
      const generation = this.generation;

      if (
        accountId === null ||
        !this.ownsProtectedRead(generation, accountId)
      ) {
        throw new Error(sessionMessages.restore);
      }

      if (rejectedToken !== undefined && this.accessToken === rejectedToken) {
        this.accessTokenExpiresAt = 0;
      }

      if (
        this.restorePromise !== null ||
        this.accessTokenExpiresAt <= Date.now()
      ) {
        await this.bootstrap();
      }

      if (
        !this.ownsProtectedRead(generation, accountId) ||
        this.accessToken === null ||
        this.accessTokenExpiresAt <= Date.now()
      ) {
        throw new Error(sessionMessages.restore);
      }

      return this.accessToken;
    },
    async readProtected<T>(
      read: (accessToken: string) => Promise<T>,
      isLive: ProtectedReadLiveness = () => true,
    ): Promise<T> {
      const accountId = this.currentUser?.id ?? null;
      const generation = this.generation;
      const ownsRead = () =>
        isLive() && this.ownsProtectedRead(generation, accountId);

      const accessToken = await this.requireAccessToken();

      if (!ownsRead()) {
        throw new Error(sessionMessages.restore);
      }

      let result: T;

      try {
        result = await read(accessToken);
      } catch (error) {
        if (!isUnauthorized(error) || !ownsRead()) {
          throw error;
        }

        const refreshedToken = await this.requireAccessToken(accessToken);

        if (!ownsRead()) {
          throw new Error(sessionMessages.restore, { cause: error });
        }

        result = await read(refreshedToken);
      }

      if (!ownsRead()) {
        throw new Error(sessionMessages.restore);
      }

      return result;
    },
    ownsProtectedRead(generation: number, accountId: string | null): boolean {
      return (
        this.generation === generation &&
        (this.currentUser?.id ?? null) === accountId &&
        !logoutPromises.has(this)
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
      (error.status !== null && error.status >= 500 && error.status !== 503))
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
