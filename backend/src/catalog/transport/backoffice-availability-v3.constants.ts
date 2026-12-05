// PostgreSQL принимает UUID с дефисами после групп по четыре цифры и с парными фигурными скобками.
const priceChoiceIdDigits = "(?:[0-9A-Fa-f]{4}-?){7}[0-9A-Fa-f]{4}";

export const priceChoiceIdPattern = new RegExp(
  String.raw`^(?:${priceChoiceIdDigits}|\{${priceChoiceIdDigits}\})$`,
);
