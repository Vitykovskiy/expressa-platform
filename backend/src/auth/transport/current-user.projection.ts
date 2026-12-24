import type { RegisteredAuthUser } from "../application/auth-repository.types";
import type { CurrentUserDto } from "./auth.dto";

export function toCurrentUserDto(user: RegisteredAuthUser): CurrentUserDto {
  return {
    ...user,
    customer:
      user.customer === null
        ? null
        : { registeredAt: user.customer.registeredAt.toISOString() },
  };
}
