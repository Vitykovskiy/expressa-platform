import { inject, onScopeDispose, provide, shallowReactive } from "vue";
import type { InjectionKey } from "vue";

const updateBlockers: InjectionKey<Set<() => boolean>> =
  Symbol("update-blockers");

export function provideUpdateBlockers() {
  const blockers = shallowReactive(new Set<() => boolean>());

  provide(updateBlockers, blockers);

  return () => Array.from(blockers).some((isBusy) => isBusy());
}

// KeepAlive сохраняет черновик и его защиту до закрытия редактора.
export function useUpdateBlocker(isBusy: () => boolean): void {
  const blockers = inject(updateBlockers, null);

  blockers?.add(isBusy);
  onScopeDispose(() => blockers?.delete(isBusy));
}
