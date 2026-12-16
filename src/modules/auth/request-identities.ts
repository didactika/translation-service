import { Injectable } from "@nestjs/common";
import ServiceKeyFormat from "./service-key.format";
import { ServiceKeyStore } from "./service-key.store";
import { TokenVerifier } from "./token.verifier";
import type { Identity } from "../../types/auth/identity.types";
import type { RequestLike } from "../../types/auth/auth.types";

/**
 * Who a request comes from, read once per request from its `Authorization`
 * header. The limit of requests and the guard both ask, in that order: the
 * limit counts each identity apart, and a call without a valid credential by
 * its address, and the credential is checked only once.
 */
@Injectable()
export class RequestIdentities {
    private readonly resolved = new WeakMap<object, Promise<Identity | null>>();

    public constructor(
        private readonly keys: ServiceKeyStore,
        private readonly tokens: TokenVerifier,
    ) {}

    /**
     * The identity of a request.
     *
     * @param request - The request.
     * @returns The identity, or null when it carries no valid credential.
     */
    public async of(request: RequestLike): Promise<Identity | null> {
        let identity = this.resolved.get(request);

        if (!identity) {
            identity = this.identify(request.headers.authorization);
            this.resolved.set(request, identity);
        }

        return await identity;
    }

    /**
     * Reads the credential of a request.
     *
     * @param header - The `Authorization` header.
     * @returns The identity, or null when there is no valid credential.
     */
    private async identify(header: string | string[] | undefined): Promise<Identity | null> {
        const value = Array.isArray(header) ? header[0] : header;
        const match = value ? /^Bearer\s+(\S+)$/i.exec(value) : null;

        if (!match) return null;

        const credential = match[1]!;

        return credential.startsWith(ServiceKeyFormat.PREFIX) ? await this.keys.identify(credential) : await this.tokens.identify(credential);
    }
}
