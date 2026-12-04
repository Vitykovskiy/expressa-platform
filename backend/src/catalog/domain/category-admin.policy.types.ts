export type CategoryAdminErrorCode =
  | "CATEGORY_NOT_FOUND"
  | "CATEGORY_ARCHIVED"
  | "CATEGORY_POSITION_CONFLICT"
  | "CATEGORY_REORDER_INVALID"
  | "CATEGORY_INVALID";

export type AdminCategory = {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  archivedAt: Date | null;
};

export type CategoryDetails = Omit<AdminCategory, "id" | "archivedAt">;
