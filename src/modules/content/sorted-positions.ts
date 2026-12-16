/**
 * Every place a needle occurs in a text, found once, so that "where is the
 * next one from here" costs a binary search instead of a scan. Scanners that
 * ask it from many places of one text stay linear in its length, whatever the
 * text holds.
 */
export default class SortedPositions {
    private readonly positions: number[] = [];

    /**
     * @param text - The text.
     * @param needle - What is looked for; occurrences that overlap are all kept.
     */
    public constructor(text: string, needle: string) {
        for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) this.positions.push(at);
    }

    /**
     * The first occurrence at or after a place.
     *
     * @param from - The place.
     * @returns Where it starts, or -1 when there is none.
     */
    public next(from: number): number {
        let low = 0;
        let high = this.positions.length;

        while (low < high) {
            const middle = (low + high) >>> 1;

            if (this.positions[middle]! < from) low = middle + 1;
            else high = middle;
        }

        return low < this.positions.length ? this.positions[low]! : -1;
    }
}
