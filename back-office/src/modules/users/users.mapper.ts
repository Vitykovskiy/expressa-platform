import type {
  Employee,
  EmployeeDto,
  Customer,
  CustomerDto,
  CustomerDetails,
  CustomerDetailsDto,
} from "./users.types";

export function mapEmployee(dto: EmployeeDto): Employee {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phoneE164,
    role: dto.role,
    accessEnabled: dto.accessEnabled,
    accountBlocked: dto.accountBlocked,
  };
}

export function mapCustomer(dto: CustomerDto): Customer {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phoneE164,
    blocked: dto.blocked,
  };
}

export function mapCustomerDetails(dto: CustomerDetailsDto): CustomerDetails {
  return {
    ...mapCustomer(dto),
    registeredAt: dto.registeredAt,
    blockReason: dto.blockReason,
    history: dto.history.map(
      ({
        action,
        occurredAt,
        actorName,
        actorPhoneE164,
        reason,
        currentBlock,
      }) => ({
        action,
        occurredAt,
        actorName,
        actorPhoneE164,
        reason,
        currentBlock,
      }),
    ),
  };
}
