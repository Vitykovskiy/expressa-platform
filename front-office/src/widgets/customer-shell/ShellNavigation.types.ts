export type ShellNavigationDestination = "auth" | "cart" | "menu" | "orders";

export interface AccountNavigationHandle {
  getAccountTrigger(): HTMLElement | null;
}

export interface ShellNavigationCategory {
  id: string;
  name: string;
}

export interface ShellNavigationProps {
  activeDestination: ShellNavigationDestination;
  activeOrdersCount?: number;
  categories: ShellNavigationCategory[];
  cartCount: number;
  isAuthenticated: boolean;
  isLogoutPending: boolean;
  selectedCategoryId?: string;
}

export interface ShellNavigationEmits {
  navigate: [destination: ShellNavigationDestination];
  openAccount: [];
  selectCategory: [categoryId: string];
}

export type ShellNavigationItem = {
  destination: ShellNavigationDestination;
  label: string;
};
