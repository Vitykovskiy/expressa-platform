export const smsPilotEndpoint = "https://smspilot.ru/api.php";
export const smsPilotSender = "INFORM";
export const smsPilotTimeoutMs = 5_000;
// Только коды отказа в отправке. Неизвестный (1) и системный (110) сбои не подтверждают отказ.
export const smsPilotSendRejectionCodes: ReadonlySet<number> = new Set([
  10, 11, 12, 13, 14, 100, 101, 102, 105, 106, 107, 108, 111, 112, 113, 115,
  122, 200, 201, 204, 210, 212, 213, 214, 215, 216, 220, 221, 222, 223, 224,
  225, 226, 227, 228, 229, 240, 243, 244, 247, 248, 249, 250, 255, 256, 257,
  258, 259, 260, 270,
]);
