/** Убираем только дату, сохраняя ведущие нули и номера длиннее трёх цифр. */
export function displayOrderNumber(number: string): string {
  return number.replace(/^\d{8}-/, "");
}
