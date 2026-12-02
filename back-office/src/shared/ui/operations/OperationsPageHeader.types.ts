export interface OperationsPageHeaderProps {
  readonly title: string;
}

export interface OperationsPageHeaderHandle {
  focusHeading(): void;
}

export interface OperationsPageAccountActions {
  readonly logout: () => void;
  readonly showNotifications: (() => void) | null;
}
