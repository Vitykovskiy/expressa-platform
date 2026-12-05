import { Controller, Get, Header } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { version } from "../../../package.json";
import { PublicVersionDto } from "./public-version.dto";

@ApiTags("public")
@Controller("public")
export class PublicVersionController {
  @Get("version")
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({
    type: PublicVersionDto,
    headers: {
      "Cache-Control": { schema: { type: "string", enum: ["no-store"] } },
    },
  })
  getVersion(): PublicVersionDto {
    return { version };
  }
}
