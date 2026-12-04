import type { Component } from "vue";
import type { AuthFormProps, AuthState, AuthStep } from "./AuthForm.types";

export type AuthScreenPresentation = Record<
  AuthStep,
  {
    icon: Component;
    title: string;
    description: (state: AuthState) => string;
  }
>;

export interface AuthScreenProps extends AuthFormProps {
  contextDescription?: string;
}
