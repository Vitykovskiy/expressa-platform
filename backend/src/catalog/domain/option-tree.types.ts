export interface OptionSection {
  id: string;
  name: string;
  parentId: string | null;
  priceDelta: number | null;
  sortOrder: number;
}
export interface OptionTree {
  required: boolean;
  sections: OptionSection[];
  options: {
    id?: string;
    name: string;
    sectionId: string | null;
    priceDelta: number | null;
    isDefault: boolean;
    sortOrder: number;
  }[];
}
export interface ProductOptionRule {
  groupId: string;
  sortOrder?: number;
  mode: "include" | "exclude" | "inherit";
  required: boolean | null;
  singleSelection: boolean | null;
  options: { id: string; hidden: boolean; priceDelta: number | null }[];
}
