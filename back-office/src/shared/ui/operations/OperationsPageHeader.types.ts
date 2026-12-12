export interface OperationsPageHeaderProps {
  readonly title: string;
}

export interface OperationsPageHeaderHandle {
  focusHeading(): void;
}

export interface OperationsPageAccountActions {
  readonly name: string | null;
  readonly showAccount: (event: MouseEvent) => void;
}
