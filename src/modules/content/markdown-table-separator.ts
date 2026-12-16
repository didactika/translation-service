/**
 * Tells the separator row of a Markdown table: cells of at least two dashes,
 * each with an optional colon on either side, between bars, the outer bars
 * optional, with spaces anywhere around them. The row is read cell by cell,
 * so a line of any length is told in linear time.
 */
export default class MarkdownTableSeparator {
    /**
     * Whether a line is the separator row of a table.
     *
     * @param line - The line.
     * @returns Whether it is.
     */
    public static test(line: string): boolean {
        let row = line.trim();

        if (row.startsWith("|")) row = row.slice(1);
        if (row.endsWith("|")) row = row.slice(0, -1);

        return row.split("|").every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
    }
}
