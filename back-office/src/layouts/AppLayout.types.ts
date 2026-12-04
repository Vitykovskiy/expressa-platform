export interface AppLayoutHandle {
  focusAccountTrigger(opener: globalThis.HTMLButtonElement | null): void;
}

export interface AppLayoutEmits {
  showAccount: [event: MouseEvent];
}

export interface AppLayoutSlots {
  default(): unknown;
}
