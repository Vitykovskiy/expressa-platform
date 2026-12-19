import {
  applyDecorators,
  Get,
  Header,
  NotFoundException,
  StreamableFile,
} from "@nestjs/common";
import { ApiParam, ApiResponse } from "@nestjs/swagger";
import {
  ApiHttpErrorDto,
  ApiValidationErrorDto,
} from "../../platform/observability/http-error.dto";

export function ProductImageRoute() {
  return applyDecorators(
    Get("images/:imageId"),
    Header("X-Content-Type-Options", "nosniff"),
    Header("Cache-Control", "no-store"),
    ApiParam({ name: "imageId", format: "uuid" }),
    ApiResponse({
      status: 200,
      content: {
        "image/webp": { schema: { type: "string", format: "binary" } },
      },
    }),
    ApiResponse({ status: 400, type: ApiValidationErrorDto }),
    ApiResponse({ status: 404, type: ApiHttpErrorDto }),
  );
}

export function productImageResponse(image: Buffer | null): StreamableFile {
  if (image === null) {
    throw new NotFoundException();
  }

  return new StreamableFile(image, { type: "image/webp" });
}
