export type AuthStep = "phone" | "otp" | "register";

export interface AuthState {
  step: AuthStep;
  name: string;
  phone: string;
  errorMessage?: string;
}

export interface AuthFormProps {
  state: AuthState;
  otp: string;
  resendRemainingSeconds: number;
  isLoading?: boolean;
  isResending?: boolean;
  canResumeOtp?: boolean;
  nameReadonly?: boolean;
}

export type AuthFormEmits = {
  updatePhone: [phone: string];
  sendCode: [];
  updateOtp: [otp: string];
  verifyOtp: [otp: string];
  updateName: [name: string];
  submitName: [];
  backToPhone: [];
};
