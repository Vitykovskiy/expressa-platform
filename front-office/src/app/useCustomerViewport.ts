import { onMounted, onUnmounted, shallowRef } from "vue";

export function useCustomerViewport() {
  const height = shallowRef(0);
  let removeListeners: (() => void) | undefined;

  onMounted(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;

    function sync(): void {
      height.value = Math.floor(viewport?.height ?? window.innerHeight);
      root.style.setProperty("--customer-viewport-height", `${height.value}px`);
      root.style.setProperty(
        "--customer-viewport-top",
        `${viewport?.offsetTop ?? 0}px`,
      );
    }

    sync();
    window.addEventListener("resize", sync);
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);

    removeListeners = () => {
      window.removeEventListener("resize", sync);
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      root.style.removeProperty("--customer-viewport-height");
      root.style.removeProperty("--customer-viewport-top");
    };
  });

  onUnmounted(() => removeListeners?.());

  return height;
}
