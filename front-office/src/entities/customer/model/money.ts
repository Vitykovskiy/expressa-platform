import { moneyFormatOptions } from "./money.constants";

const formatter = new Intl.NumberFormat("ru-RU", moneyFormatOptions);

export function formatRubles(value: number): string {
  return formatter.format(value);
}
