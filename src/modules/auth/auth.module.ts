import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuditModule } from "../audit/audit.module";
import { AuthGuard } from "./auth.guard";
import { RequestIdentities } from "./request-identities";
import { ServiceKeyStore } from "./service-key.store";
import { TokenVerifier } from "./token.verifier";

/**
 * Who may call the API: the guard every route goes through, the service keys
 * and the tokens of the trusted issuer. The identity of a request is also
 * given to the limit of requests, which counts each identity apart.
 */
@Module({
    imports: [AuditModule],
    providers: [ServiceKeyStore, TokenVerifier, RequestIdentities, { provide: APP_GUARD, useClass: AuthGuard }],
    exports: [RequestIdentities],
})
export class AuthModule {}
