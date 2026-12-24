export const reminderPollMs = 5_000;
export const minuteMs = 60_000;
export const reminderGapMs = 30_000;
export const reminderLifetimeMs = 5 * minuteMs;
export const reminderKinds = [
  "first",
  "second",
  "unconfirmed",
  "check",
  "waiting",
  "upcoming",
  "pickup",
] as const;
