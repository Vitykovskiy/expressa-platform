export interface LocallyIssuedCode {
  rejectedAttempts: number;
  readonly retryDeadline: number | undefined;
}
