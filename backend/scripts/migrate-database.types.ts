export type MigrationMode =
  "deploy" | "adopt" | "provision" | "provision-schema" | "inspect";

export interface AppliedMigration {
  version: number;
  name: string;
  checksum: string;
}

export interface MigrationRevision extends AppliedMigration {
  sql: string;
}
