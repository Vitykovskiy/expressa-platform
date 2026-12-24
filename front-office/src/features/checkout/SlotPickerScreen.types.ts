import type { PickupChoice } from "@/shared/api/pickup-slots.api.types";

export type SlotPickerScreenProps = {
  choices: PickupChoice[];
  selection: string | null;
  loading: boolean;
  readFailed: boolean;
  intakeClosed?: boolean;
  dayLabel: string;
  reconfirmedTotalRub: number | null;
  confirmTotal: boolean;
  conflict: string | null;
  busy: boolean;
  locked: boolean;
  canSubmit: boolean;
  message: string | null;
};

export type SlotPickerScreenEmits = {
  select: [value: string];
  confirm: [];
  refresh: [];
  back: [];
};
