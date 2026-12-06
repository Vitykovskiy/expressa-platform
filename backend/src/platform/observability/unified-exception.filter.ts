import {
  Catch,
  type ArgumentsHost,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { Request } from "express";
import { ObservabilityLogger } from "./observability-logger.service";
import { ObservabilityMetrics } from "./observability-metrics.service";
import type { RequestWithId } from "./request-observability.middleware.types";
import { getMatchedRoutePath, getRequestPath } from "./request-path";
import {
  clientMessages,
  invalidPriceChoiceAvailabilityRequest,
  priceChoiceAvailabilityPath,
} from "./unified-exception.filter.constants";
import type { StructuredErrorResponse } from "./unified-exception.filter.types";

function isStructuredErrorResponse(
  response: unknown,
): response is StructuredErrorResponse {
  return (
    typeof response === "object" &&
    response !== null &&
    "code" in response &&
    typeof response.code === "string" &&
    "message" in response &&
    typeof response.message === "string" &&
    "details" in response
  );
}

function isOtpRoute(path: string | undefined): boolean {
  return (
    path === "/api/v2/auth/otp/request" || path === "/api/v2/auth/otp/verify"
  );
}

@Catch()
export class UnifiedExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly logger: ObservabilityLogger,
    private readonly metrics: ObservabilityMetrics,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId & Pick<Request, "path">>();
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;
    const isServerError = statusCode >= HttpStatus.INTERNAL_SERVER_ERROR;
    let errorResponse: StructuredErrorResponse;

    if (!isStructuredErrorResponse(exceptionResponse)) {
      const isPriceChoiceAvailabilityBadRequest =
        statusCode === HttpStatus.BAD_REQUEST &&
        request.method === "PATCH" &&
        priceChoiceAvailabilityPath.test(request.path);

      errorResponse = isPriceChoiceAvailabilityBadRequest
        ? invalidPriceChoiceAvailabilityRequest
        : {
            code: HttpStatus[statusCode]?.toString() ?? "INTERNAL_SERVER_ERROR",
            message: clientMessages[statusCode] ?? "Internal server error",
            details: null,
          };
    } else if (isServerError) {
      errorResponse = {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
        details: null,
      };
    } else {
      errorResponse = exceptionResponse;
    }

    const requestId = request.requestId ?? "unknown";
    // ExpressAdapter возвращает originalUrl; базовый Nest adapter типизирует результат как any.
    const requestUrl = httpAdapter.getRequestUrl(request) as string | undefined;
    const requestPath = getRequestPath(requestUrl);

    this.metrics.recordApiError();
    if (isOtpRoute(getMatchedRoutePath(request))) {
      this.metrics.recordOtpFailure();
    }

    this.logger.log({
      event: "http_error",
      level: isServerError ? "error" : "info",
      method: request.method ?? "UNKNOWN",
      path: requestPath,
      requestId,
      statusCode,
    });
    httpAdapter.reply(
      context.getResponse(),
      {
        ...errorResponse,
        requestId,
      },
      statusCode,
    );
  }
}
