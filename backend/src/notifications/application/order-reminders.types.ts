import type {
  DueReminder,
  ReminderSource,
} from "../domain/order-reminders.types";

export interface ReminderRepository {
  active(): Promise<readonly ReminderSource[]>;
  enqueue(reminders: readonly DueReminder[]): Promise<void>;
}
