import "vue-router";
import type { OperationsSkeletonProps } from "../shared/ui/operations/OperationsSkeleton.types";

declare module "vue-router" {
  interface RouteMeta {
    readonly title?: string;
    readonly administratorOnly?: boolean;
    readonly skeleton?: Pick<OperationsSkeletonProps, "variant" | "count">;
  }
}
