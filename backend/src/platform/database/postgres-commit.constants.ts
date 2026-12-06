// PostgreSQL 16: проверки отложенных ограничений и сериализации до записи COMMIT.
export const postgresCommitRejectionSources: ReadonlyMap<
  string,
  { readonly file: string; readonly routine: string }
> = new Map([
  ["23503", { file: "ri_triggers.c", routine: "ri_ReportViolation" }],
  ["23505", { file: "nbtinsert.c", routine: "_bt_check_unique" }],
  [
    "23P01",
    { file: "execIndexing.c", routine: "check_exclusion_or_unique_constraint" },
  ],
  [
    "40001",
    { file: "predicate.c", routine: "PreCommit_CheckForSerializationFailure" },
  ],
]);
