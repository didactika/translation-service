import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ContractDocuments } from "./contracts/contract-documents";
import { ContractsController } from "./contracts/contracts.controller";
import { AuthModule } from "./auth/auth.module";
import { RequestIdentities } from "./auth/request-identities";
import { AuditModule } from "./audit/audit.module";
import { EngineModule } from "./engine/engine.module";
import { EngineInfoController } from "./requests/engine-info.controller";
import { ImmediateTranslationService } from "./requests/immediate-translation.service";
import { RequestsModule } from "./requests/requests.module";
import { TranslationsController } from "./requests/translations.controller";
import { OperationsController } from "./operations/operations.controller";
import { OperationsService } from "./operations/operations.service";
import { HalPages } from "../shared/http/hal-pages";
import { ProblemFilter } from "../shared/http/problem.filter";
import type { RequestLike } from "../types/auth/auth.types";

/**
 * The HTTP API v1. Every route goes through the limit of
 * `RATE_LIMIT_PER_MINUTE` requests per identity, or per address for a call
 * without a valid credential, and through authentication. The limit reads the
 * identity itself, so that it counts each identity apart whichever of the
 * two guards runs first, and counts the calls of an identity to every route
 * together, not route by route.
 *
 * A feature joins the API by adding its module to `imports`.
 */
@Module({
    imports: [
        AuthModule,
        AuditModule,
        EngineModule,
        RequestsModule,
        ThrottlerModule.forRootAsync({
            imports: [AuthModule],
            inject: [ConfigService, RequestIdentities],
            useFactory: (config: ConfigService, identities: RequestIdentities) => ({
                throttlers: [{ name: "default", ttl: 60_000, limit: config.getOrThrow<number>("RATE_LIMIT_PER_MINUTE") }],
                getTracker: async (request: Record<string, unknown>) => {
                    const identity = await identities.of(request as unknown as RequestLike);

                    return identity ? `identity:${identity.subject}` : `address:${String(request.ip ?? "unknown")}`;
                },
                generateKey: (_context: unknown, tracker: string, name: string) => `${name}:${tracker}`,
            }),
        }),
    ],
    controllers: [TranslationsController, EngineInfoController, OperationsController, ContractsController],
    providers: [
        OperationsService,
        ContractDocuments,
        HalPages,
        ImmediateTranslationService,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, inject: [ConfigService], useFactory: (config: ConfigService) => new ProblemFilter(config.getOrThrow<string>("PUBLIC_BASE_URL")) },
    ],
})
export class ApiModule {}
