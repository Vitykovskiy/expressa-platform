export interface OrderDatePaginationProps {
  selectedDate: string;
  today: string;
  disabled: boolean;
}

export interface OrderDatePaginationEmits {
  select: [date: string];
}
