import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ProblemError } from "../../shared/http/problem.error";
import { AuditService } from "../audit/audit.service";
import { PUBLIC_ROUTE, REQUIRED_SCOPE } from "./auth.decorators";
import { RequestIdentities } from "./request-identities";
import type { RequestLike } from "../../types/auth/auth.types";

/**
 * Lets a request through only with a valid service key or token that has the
 * scope of the route. Every route needs one unless it is marked public; a route
 * that forgot to name its scope is closed, not open.
 *
 * Every refusal is written to the audit log.
 */
@Injectable()
export class AuthGuard implements CanActivate {
    public constructor(
        private readonly reflector: Reflector,
        private readonly identities: RequestIdentities,
        private readonly audit: AuditService,
    ) {}

    /**
     * Decides whether the request goes on.
     *
     * @param context - The request.
     * @returns Whether it goes on.
     * @throws ProblemError 401 or 403 when it does not.
     */
    public async canActivate(context: ExecutionContext): Promise<boolean> {
        const targets = [context.getHandler(), context.getClass()];

        if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) return true;

        const request = context.switchToHttp().getRequest<RequestLike>();
        const route = `${request.method ?? "?"} ${request.routeOptions?.url ?? "?"}`;
        const scope = this.reflector.getAllAndOverride<string>(REQUIRED_SCOPE, targets);
        const identity = await this.identities.of(request);

        if (!identity) {
            this.audit.record({ subject: "anonymous", action: route, target: "api", result: "unauthorized" });

            throw new ProblemError(401, "unauthorized", "A valid service key or token is required.");
        }

        if (!scope || !identity.scopes.has(scope)) {
            this.audit.record({ subject: identity.subject, action: route, target: "api", result: "forbidden" });

            throw ProblemError.forbidden(scope ?? "none");
        }

        request.identity = identity;

        return true;
    }
}
