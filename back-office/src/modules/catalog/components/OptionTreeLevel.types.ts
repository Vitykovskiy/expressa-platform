import type { OptionNode } from "../option-tree.types";

export interface OptionTreeActionsProps {
  readonly parent: OptionNode | null;
  readonly disabled: boolean;
}

export interface OptionTreeLevelProps extends OptionTreeActionsProps {
  readonly groups: ReadonlyMap<string | null, readonly OptionNode[]>;
  readonly depth: number;
}

export interface OptionTreeLevelEmits {
  add: [kind: OptionNode["kind"], parentId: string | null];
}
