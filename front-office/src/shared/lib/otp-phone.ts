export function normalizeOtpPhone(value: string): string | null {
  const input = value.trim();

  if (!/^[+\d().\s-]+$/.test(input)) {
    return null;
  }

  const digits = input.replace(/\D/g, "");

  if (input.startsWith("+")) {
    return /^7\d{10}$/.test(digits) ? `+${digits}` : null;
  }

  if (/^[78]\d{10}$/.test(digits)) {
    return `+7${digits.slice(1)}`;
  }

  return /^[3-9]\d{9}$/.test(digits) ? `+7${digits}` : null;
}
