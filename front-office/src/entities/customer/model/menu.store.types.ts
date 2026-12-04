import type { PublicMenu } from "@/shared/api/public-menu.api";

type MenuStatus = "idle" | "loading" | "ready" | "error";

export type MenuState = {
  loadPromise: Promise<void> | null;
  menu: PublicMenu | null;
  status: MenuStatus;
};
