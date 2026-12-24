import { dueReminder, orderAttention } from "../domain/order-reminders";
import type { OrderAttention } from "../domain/order-reminders.types";
import type { ReminderRepository } from "./order-reminders.types";

export class OrderRemindersUseCase {
  constructor(private readonly repository: ReminderRepository) {}

  async attention(): Promise<OrderAttention[]> {
    const orders = await this.repository.active();

    return orders.map(orderAttention).filter((item) => item !== null);
  }

  async schedule(): Promise<void> {
    const orders = await this.repository.active();
    const due = orders.map(dueReminder).filter((item) => item !== null);

    if (due.length) {
      await this.repository.enqueue(due);
    }
  }
}
