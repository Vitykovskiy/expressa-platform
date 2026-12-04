import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";
import type { CurrentAuth as CurrentAuthData } from "./current-auth.decorator.types";
import { hasRequestHeaders } from "./request-headers";

export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentAuthData => {
    const request = context.switchToHttp().getRequest<unknown>();

    if (!hasRequestHeaders(request) || request.auth === undefined) {
      throw new UnauthorizedException();
    }

    return request.auth;
  },
);
