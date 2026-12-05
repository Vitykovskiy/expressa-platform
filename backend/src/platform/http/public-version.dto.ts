import { ApiProperty } from "@nestjs/swagger";

export class PublicVersionDto {
  @ApiProperty({ description: "Release version of the serving backend." })
  version!: string;
}
