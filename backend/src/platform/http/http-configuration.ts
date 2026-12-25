import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { Express } from "express";
import { BlockList, isIP } from "node:net";
import { getCorsOrigins } from "../config/environment";
import {
  apiPrefix,
  apiPrefixExclusions,
  bearerSecuritySchemeName,
  refreshCookieSecuritySchemeName,
} from "./http-configuration.constants";

export function isApiDocumentationEnabled(
  environment: string | undefined,
): boolean {
  return environment === "local" || environment === "development";
}

export function createOpenApiDocument(app: INestApplication) {
  const configuration = new DocumentBuilder()
    .setTitle("Expressa API")
    .setVersion("2.12.0")
    .addBearerAuth(undefined, bearerSecuritySchemeName)
    .addCookieAuth(
      refreshCookieSecuritySchemeName,
      undefined,
      refreshCookieSecuritySchemeName,
    )
    .build();

  return SwaggerModule.createDocument(app, configuration);
}

export function configureHttp(
  app: INestApplication,
  environment: string | undefined,
): void {
  const express = app.getHttpAdapter().getInstance() as Express;

  configureProxyTrust(express, environment);
  app.enableCors({
    credentials: true,
    origin: getCorsOrigins(process.env),
    exposedHeaders: ["Retry-After"],
  });
  app.setGlobalPrefix(apiPrefix, {
    exclude: apiPrefixExclusions,
  });

  if (!isApiDocumentationEnabled(environment)) {
    return;
  }

  SwaggerModule.setup("docs", app, createOpenApiDocument(app), {
    jsonDocumentUrl: "docs/openapi.json",
    raw: ["json"],
  });
}

function configureProxyTrust(
  express: Express,
  environment: string | undefined,
): void {
  const trustedAddresses = new BlockList();

  trustedAddresses.addSubnet("127.0.0.0", 8);
  trustedAddresses.addSubnet("10.0.0.0", 8);
  trustedAddresses.addSubnet("172.16.0.0", 12);
  trustedAddresses.addSubnet("192.168.0.0", 16);
  trustedAddresses.addAddress("::1", "ipv6");

  // На стендах между Caddy и backend может стоять Nginx одного из офисов.
  const maxProxyHops =
    environment === "development" || environment === "staging" ? 2 : 1;

  express.set("trust proxy", (address: string, hop: number) => {
    const family = isIP(address);

    if (hop >= maxProxyHops || family === 0) {
      return false;
    }

    return trustedAddresses.check(address, family === 4 ? "ipv4" : "ipv6");
  });
}
