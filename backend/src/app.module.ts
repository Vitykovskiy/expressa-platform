import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { CatalogModule } from "./catalog/catalog.module";
import { OrdersModule } from "./orders/orders.module";
import { StaffUsersModule } from "./staff-users/staff-users.module";
import { ServiceSettingsModule } from "./service-settings/service-settings.module";
import { validateEnvironment } from "./platform/config/environment";
import { AuthModule } from "./auth/auth.module";
import { DatabaseModule } from "./platform/database/database.module";
import { HealthModule } from "./platform/health/health.module";
import { PublicVersionController } from "./platform/http/public-version.controller";
import { ObservabilityModule } from "./platform/observability/observability.module";

@Module({
  controllers: [PublicVersionController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    AuthModule,
    CatalogModule,
    OrdersModule,
    StaffUsersModule,
    ServiceSettingsModule,
    DatabaseModule,
    HealthModule,
    ObservabilityModule,
  ],
})
export class AppModule {}
