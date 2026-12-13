import type { PlannedBlock, Unit } from "../../types/translation/translation.types";

const SENTENCE_END = /[.?!¿¡。？！…]["'”’)\]]*$/u;

/**
 * Cuts the units to translate into blocks of at most `maxUnits`, each of one
 * source language. Segments keep their order: a block is a run of consecutive
 * segments in one language, cut after the end of a sentence when there is one
 * in the last fifth of the block, so that the engine gets whole sentences.
 * Texts and documents are grouped by language whatever their order.
 */
export default class BlockPlanner {
    /**
     * Plans the blocks.
     *
     * @param units - The units to translate into one target language, in order.
     * @param timed - Whether the units are timed segments, whose order matters.
     * @param maxUnits - The most units in a block.
     * @returns The blocks, numbered from 0.
     */
    public static plan(units: readonly Unit[], timed: boolean, maxUnits: number): PlannedBlock[] {
        const runs: { source: string; units: Unit[] }[] = [];

        if (timed) {
            for (const unit of units) {
                const last = runs.at(-1);
                const follows = last && last.source === unit.language && last.units.at(-1)!.index === unit.index - 1;

                if (follows) last.units.push(unit);
                else runs.push({ source: unit.language, units: [unit] });
            }
        } else {
            const byLanguage = new Map<string, Unit[]>();

            for (const unit of units) byLanguage.set(unit.language, [...(byLanguage.get(unit.language) ?? []), unit]);
            for (const [source, grouped] of byLanguage) runs.push({ source, units: grouped });
        }

        const blocks: PlannedBlock[] = [];

        for (const run of runs) {
            let at = 0;

            while (at < run.units.length) {
                let end = Math.min(at + maxUnits, run.units.length);

                if (timed && end < run.units.length) {
                    const floor = at + Math.ceil(maxUnits * 0.8);

                    for (let cut = end; cut > floor; cut--) {
                        if (SENTENCE_END.test(run.units[cut - 1]!.text.trim())) {
                            end = cut;
                            break;
                        }
                    }
                }

                blocks.push({ index: blocks.length, source: run.source, units: run.units.slice(at, end).map((unit) => unit.index) });
                at = end;
            }
        }

        return blocks;
    }
}
