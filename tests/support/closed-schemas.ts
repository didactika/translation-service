import type { Json } from "./types/common.types";

/**
 * Closes the object schemas of a contract for the tests, so that an answer or
 * an event with a field the contract does not describe fails its check
 * instead of passing unnoticed. An object schema that says nothing of
 * `additionalProperties` gets `unevaluatedProperties: false`; the parts of an
 * `allOf` are closed together at the `allOf`, never one by one, so that each
 * part still sees the fields of the others.
 */
export default class ClosedSchemas {
    /** Keys whose values are data, not schemas. */
    private static readonly DATA_KEYS = new Set(["examples", "example", "const", "enum", "default"]);

    /**
     * A copy of a document, or of part of one, with its object schemas closed.
     *
     * @param document - The document, or its `components`.
     * @returns The copy.
     */
    public static of(document: Json): Json {
        const members = ClosedSchemas.allOfMembers(document);

        return ClosedSchemas.close(document, false, members) as Json;
    }

    /**
     * The names of the components used as a part of an `allOf`, which must stay open.
     *
     * @param node - The document.
     * @returns The `$ref` targets.
     */
    private static allOfMembers(node: unknown, found = new Set<string>()): Set<string> {
        if (Array.isArray(node)) {
            for (const item of node) ClosedSchemas.allOfMembers(item, found);

            return found;
        }

        if (!node || typeof node !== "object") return found;

        for (const [key, value] of Object.entries(node as Json)) {
            if (key === "allOf" && Array.isArray(value)) {
                for (const part of value) if (part && typeof part === "object" && typeof (part as Json).$ref === "string") found.add(((part as Json).$ref as string).split("/").pop()!);
            }

            ClosedSchemas.allOfMembers(value, found);
        }

        return found;
    }

    private static close(node: unknown, member: boolean, members: Set<string>, name?: string): unknown {
        if (Array.isArray(node)) return node.map((item) => ClosedSchemas.close(item, false, members));
        if (!node || typeof node !== "object") return node;

        const source = node as Json;
        const copy: Json = {};

        for (const [key, value] of Object.entries(source)) {
            if (ClosedSchemas.DATA_KEYS.has(key)) copy[key] = value;
            else if (key === "allOf" && Array.isArray(value)) copy[key] = value.map((part) => ClosedSchemas.close(part, true, members));
            else if (key === "schemas" && value && typeof value === "object" && !Array.isArray(value)) copy[key] = Object.fromEntries(Object.entries(value as Json).map(([component, schema]) => [component, ClosedSchemas.close(schema, false, members, component)]));
            else copy[key] = ClosedSchemas.close(value, false, members);
        }

        const open = member || (name !== undefined && members.has(name)) || "additionalProperties" in source || "unevaluatedProperties" in source;

        if (!open && (source.properties !== undefined || source.allOf !== undefined)) copy.unevaluatedProperties = false;

        return copy;
    }
}
