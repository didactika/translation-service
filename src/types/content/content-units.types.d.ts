import type { Unit } from "../translation/translation.types";
import type { ParsedDocument } from "./document-codec.types";

/** The units of a content, and the document taken apart when it is one. */
export interface ContentUnits {
    readonly units: readonly Unit[];
    readonly document: ParsedDocument | null;
}
