import { nextTick } from "vue";
import { canMaskPhoneInput, maskPhoneInput } from "./phone";

export function usePhoneField(updateValue: (phone: string) => void) {
  async function emitPhoneChange(event: globalThis.Event) {
    if (!(event.target instanceof globalThis.HTMLInputElement)) {
      return;
    }

    await updatePhoneInput(event.target);
  }

  async function updatePhoneInput(input: globalThis.HTMLInputElement) {
    const masked = maskPhoneInput(
      input.value,
      input.selectionStart ?? input.value.length,
    );

    input.value = masked.phone;
    updateValue(masked.phone);
    await nextTick();

    if (
      input === globalThis.document.activeElement &&
      input.value === masked.phone
    ) {
      input.setSelectionRange(masked.caret, masked.caret);
    }
  }

  async function handlePhoneDeletion(event: globalThis.InputEvent) {
    if (!(event.target instanceof globalThis.HTMLInputElement)) {
      return;
    }

    const input = event.target;
    const caret = input.selectionStart;
    const backward = event.inputType === "deleteContentBackward";
    const forward = event.inputType === "deleteContentForward";

    if (
      (!backward && !forward) ||
      !input.value.startsWith("+7") ||
      !canMaskPhoneInput(input.value) ||
      caret === null ||
      caret !== input.selectionEnd
    ) {
      return;
    }

    if (forward && caret < 3) {
      event.preventDefault();

      return;
    }

    if (backward && caret <= 3) {
      event.preventDefault();

      if (input.value === "+7") {
        input.value = "";
        await updatePhoneInput(input);
      }

      return;
    }

    let index = backward ? caret - 1 : Math.max(3, caret);

    if (/\d/.test(input.value[index] ?? "")) {
      return;
    }

    // Разделитель маски удаляется вместе с соседней цифрой, а не появляется снова.
    while (index >= 3 && index < input.value.length) {
      if (/\d/.test(input.value[index] ?? "")) {
        event.preventDefault();
        input.setRangeText("", index, index + 1, "start");
        await updatePhoneInput(input);

        return;
      }

      index += backward ? -1 : 1;
    }
  }

  return { emitPhoneChange, handlePhoneDeletion };
}
