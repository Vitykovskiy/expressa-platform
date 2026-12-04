export type MigrationMode = "deploy" | "adopt" | "provision";

export interface AppliedMigration {
  version: number;
  name: string;
  checksum: string;
}
