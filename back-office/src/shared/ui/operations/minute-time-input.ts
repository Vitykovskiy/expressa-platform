/** Маска вставляет двоеточие между парами цифр и сохраняет позицию редактирования. */
export function maskMinuteTime(event: globalThis.Event): string | null {
  const input = event.target;

  if (!(input instanceof globalThis.HTMLInputElement)) {
    return null;
  }

  const raw = input.value;
  const caret = input.selectionStart ?? raw.length;
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  const hasMinutes =
    digits.length > 2 || (digits.length === 2 && raw.endsWith(":"));
  const formatted = hasMinutes
    ? `${digits.slice(0, 2)}:${digits.slice(2)}`
    : digits;

  if (raw !== formatted) {
    const beforeCaret = raw.slice(0, caret);
    const digitsBeforeCaret = Math.min(
      digits.length,
      beforeCaret.replace(/\D/g, "").length,
    );
    const afterColon =
      digitsBeforeCaret > 2 ||
      (digitsBeforeCaret === 2 && beforeCaret.includes(":"));
    const nextCaret = digitsBeforeCaret + (hasMinutes && afterColon ? 1 : 0);

    input.value = formatted;
    input.setSelectionRange(nextCaret, nextCaret);
  }

  return formatted;
}

/** При удалении рядом с двоеточием включаем соседнюю цифру в обычное удаление браузера. */
export function selectTimeSeparator(event: globalThis.InputEvent): void {
  const input = event.target;

  if (
    !(input instanceof globalThis.HTMLInputElement) ||
    input.value[2] !== ":" ||
    input.selectionStart !== input.selectionEnd
  ) {
    return;
  }

  if (
    event.inputType === "deleteContentBackward" &&
    input.selectionStart === 3
  ) {
    input.setSelectionRange(1, 3);
  } else if (
    event.inputType === "deleteContentForward" &&
    input.selectionStart === 2
  ) {
    input.setSelectionRange(2, 4);
  }
}
