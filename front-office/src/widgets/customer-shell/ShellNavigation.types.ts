import type { Component } from "vue";

export type ShellNavigationTarget = "cart" | "menu" | "orders";
export type ShellNavigationDestination = ShellNavigationTarget | "auth";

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
  selectedCategoryId?: string;
}

export interface ShellNavigationEmits {
  navigate: [destination: ShellNavigationTarget];
  openAccount: [];
  selectCategory: [categoryId: string];
}

export type ShellNavigationItem = {
  destination: ShellNavigationTarget;
  icon: Component;
  label: string;
};
