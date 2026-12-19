import { applyDecorators, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiExtraModels,
  ApiOperation,
  ApiResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import { ApiHttpErrorDto } from "../../platform/observability/http-error.dto";
import { SourceProductDto, SourceProductUpdateDto } from "./source-menu.dto";
import { productImageMaxBytes } from "./source-product-upload.constants";

export function ProductWrite(summary: string, dto: typeof SourceProductDto) {
  return applyDecorators(
    UseInterceptors(
      FileInterceptor("image", {
        limits: {
          files: 1,
          fields: 1,
          parts: 3,
          fieldSize: 100 * 1024,
          fileSize: productImageMaxBytes,
        },
      }),
    ),
    ApiExtraModels(SourceProductDto, SourceProductUpdateDto),
    ApiOperation({
      summary,
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: getSchemaPath(dto) } },
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["product", "image"],
              properties: {
                product: {
                  type: "string",
                  description:
                    "JSON-encoded SourceProductDto without removeImage.",
                },
                image: {
                  type: "string",
                  format: "binary",
                  description:
                    "One static JPEG, PNG or WebP up to 8 MiB and 40 megapixels.",
                },
              },
            },
          },
        },
      },
    }),
    ApiResponse({
      status: 413,
      type: ApiHttpErrorDto,
      description: "Image exceeds 8 MiB",
    }),
  );
}
