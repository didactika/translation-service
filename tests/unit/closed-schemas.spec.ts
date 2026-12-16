import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import ClosedSchemas from "../support/closed-schemas";
import { OpenApiContract } from "../support/contract";

describe("the closed contract checks", () => {
    it("refuse a field the schema does not describe, and keep open what says so or what an allOf joins", () => {
        const components = ClosedSchemas.of({
            schemas: {
                Envelope: { type: "object", required: ["uuid"], properties: { uuid: { type: "string" } } },
                Open: { type: "object", properties: { a: { type: "string" } }, additionalProperties: true },
                Message: { allOf: [{ $ref: "#/components/schemas/Envelope" }, { type: "object", properties: { body: { type: "object", properties: { text: { type: "string" } } } } }] },
            },
        });
        const ajv = new Ajv2020({ strict: false });

        ajv.addSchema({ $id: "contract", components });

        const message = ajv.compile({ $ref: "contract#/components/schemas/Message" });
        const open = ajv.compile({ $ref: "contract#/components/schemas/Open" });

        expect(message({ uuid: "x", body: { text: "Hola" } })).toBe(true);
        expect(message({ uuid: "x", body: { text: "Hola" }, extra: 1 })).toBe(false);
        expect(message({ uuid: "x", body: { text: "Hola", extra: 1 } })).toBe(false);
        expect(open({ a: "x", extra: 1 })).toBe(true);
    });

    it("refuse an answer with a field or a content type the OpenAPI document does not list", () => {
        const contract = new OpenApiContract();
        const problem = { type: "https://translation.example.org/problems/not-found", title: "Not found", status: 404, code: "not_found" };
        const check = (contentType: string, body: unknown) => contract.check({ method: "GET", route: "/v1/translations/{uuid}", status: 404, contentType, body });

        expect(check("application/problem+json; charset=utf-8", problem)).toEqual([]);
        expect(check("application/problem+json; charset=utf-8", { ...problem, extra: 1 })).toEqual([expect.stringContaining("unevaluated properties")]);
        expect(check("application/json; charset=utf-8", problem)).toEqual([expect.stringContaining("which the contract does not list")]);
    });
});
