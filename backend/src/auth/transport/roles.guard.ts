import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  hasCustomerOrStaffAccess,
  hasStaffAccess,
} from "../domain/staff-access";
import type { RolePolicy } from "../domain/auth.types";
import type { CurrentAuth } from "./current-auth.decorator.types";
import { hasRequestHeaders } from "./request-headers";
import { rolesMetadataKey } from "./roles.decorator.constants";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const policy = this.reflector.getAllAndOverride<RolePolicy>(
      rolesMetadataKey,
      [context.getHandler(), context.getClass()],
    );

    if (policy === undefined) {
      return true;
    }

    const request = context.switchToHttp().getRequest<unknown>();

    if (!hasRequestHeaders(request) || request.auth === undefined) {
      throw new UnauthorizedException();
    }

    if (this.isAllowed(request.auth, policy)) {
      return true;
    }

    throw new HttpException(
      { code: "ACCESS_DENIED", details: null, message: "Access denied" },
      HttpStatus.FORBIDDEN,
    );
  }

  private isAllowed(auth: CurrentAuth, policy: RolePolicy): boolean {
    if (policy === "CustomerContext") {
      return auth.context === "customer";
    }

    if (policy === "Customer") {
      return auth.context === "customer" && auth.customer !== null;
    }

    if (policy === "CustomerOrStaff") {
      return hasCustomerOrStaffAccess(auth);
    }

    if (policy === "Staff") {
      return hasStaffAccess(auth);
    }

    if (policy === "Administrator") {
      return hasStaffAccess(auth) && auth.employee?.role === "administrator";
    }

    return false;
  }
}
