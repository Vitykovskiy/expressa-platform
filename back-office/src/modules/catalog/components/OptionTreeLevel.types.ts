import type { OptionNode } from "../option-tree.types";

export interface OptionTreeActionsProps {
  readonly parent: OptionNode | null;
  readonly disabled: boolean;
}

export type OptionGroups = ReadonlyMap<string | null, readonly OptionNode[]>;

export interface OptionTreeRow {
  readonly node: OptionNode;
  readonly path: readonly OptionNode[];
  readonly guides: readonly { key: string; continues: boolean }[];
  readonly collapsed: boolean;
}

export interface OptionPlacement {
  readonly parentId: string | null;
  readonly beforeId: string | null;
}

export interface OptionDropTarget extends OptionPlacement {
  readonly lineKey: string;
  readonly side: "before" | "after";
  readonly depth: number;
  readonly description: string;
}

export interface OptionTreeActionsEmits {
  add: [kind: OptionNode["kind"], parentId: string | null];
  ungroup: [node: OptionNode];
}
