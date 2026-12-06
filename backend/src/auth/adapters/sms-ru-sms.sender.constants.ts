export const smsRuEndpoint = "https://sms.ru/sms/send";
export const smsRuTimeoutMs = 5_000;
export const smsRuAcceptedStatusCode = 100;
// Коды документированного отказа в отправке. При сбоях 220 и 500 исход неизвестен.
export const smsRuSendRejectionCodes: ReadonlySet<number> = new Set([
  200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214,
  215, 216, 217, 218, 221, 222, 230, 231, 232, 233, 300, 301, 302, 501, 502,
  503, 504, 505, 506, 507, 509, 550,
]);
