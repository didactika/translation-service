import { describe, expect, it } from "vitest";
import DocumentCodec from "../../src/modules/content/document-codec";
import HtmlTokenScanner from "../../src/modules/content/html-token-scanner";
import MarkdownInlineScanner from "../../src/modules/content/markdown-inline-scanner";
import MarkdownTableSeparator from "../../src/modules/content/markdown-table-separator";

/** The expressions the scanners replace, kept here only as the reference they must agree with. */
const REFERENCE = {
    markdownInline: /(`+[^`]*`+|!\[|\]\([^)]*\)|\]\[[^\]]*\]|<[^>]+>|\[|\]|\s+#+\s*$)/g,
    htmlToken: /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/?([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g,
    tableSeparator: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
};

const random = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;

    return seed / 2_147_483_648;
};

const texts = (pieces: readonly string[], count: number, seed: number): string[] => {
    const next = random(seed);

    return Array.from({ length: count }, () => Array.from({ length: Math.floor(next() * 24) }, () => pieces[Math.floor(next() * pieces.length)]!).join(""));
};

const timed = (work: () => unknown): number => {
    const started = performance.now();

    work();

    return performance.now() - started;
};

describe("the scanners of documents", () => {
    it("find exactly the Markdown literals the former expression found", () => {
        for (const text of texts(["`", "``", "!", "[", "]", "(", ")", "<", ">", "#", " ", "\t", "a", "b", "](", "][", "![", " #", "# "], 20_000, 7)) {
            const expected = [...text.matchAll(REFERENCE.markdownInline)].map((match) => ({ start: match.index, end: match.index + match[0].length }));

            expect(MarkdownInlineScanner.literals(text), JSON.stringify(text)).toEqual(expected);
        }
    });

    it("find exactly the HTML tokens the former expression found", () => {
        for (const text of texts(["<", ">", "!", "-", "--", "-->", "<!--", "<!", "<![CDATA[", "]]>", "]", "\"", "'", "/", "</", "a", "B", "1", ":", "_", " ", "=", "\n", "x"], 20_000, 11)) {
            const expected = [...text.matchAll(REFERENCE.htmlToken)].map((match) => ({ start: match.index, end: match.index + match[0].length, name: match[1] }));

            expect(HtmlTokenScanner.tokens(text), JSON.stringify(text)).toEqual(expected);
        }
    });

    it("tell the separator rows of Markdown tables as the former expression did", () => {
        for (const line of texts(["|", "-", "--", ":", " ", "\t", "x", "\u00a0", "\n"], 20_000, 13)) {
            expect(MarkdownTableSeparator.test(line), JSON.stringify(line)).toBe(REFERENCE.tableSeparator.test(line));
        }
    });

    it("take apart adversarial documents of 50 000 repetitions in linear time", () => {
        const repeated = (piece: string) => piece.repeat(50_000);
        const documents: ["html" | "markdown" | "plain", string][] = [
            ["html", repeated("<!--")],
            ["html", repeated("<!")],
            ["html", repeated("<![CDATA[")],
            ["html", repeated("<")],
            ["html", `<A${repeated("-")}`],
            ["html", `<A"${repeated("\"<A\"")}`],
            ["html", `<A'${repeated("'<A'")}`],
            ["html", repeated("<A")],
            ["html", repeated("<a b=\"")],
            ["markdown", repeated(" ")],
            ["markdown", `a${repeated(" ")}x`],
            ["markdown", repeated("](")],
            ["markdown", repeated("][")],
            ["markdown", repeated("<")],
            ["markdown", repeated("`a")],
            ["markdown", `x${repeated(" #")}x`],
            ["markdown", `|${repeated(" ")}|x`],
            ["markdown", `| a |\n|${repeated(" ")}-- x`],
            ["markdown", `| a |\n${repeated("|--")}|x`],
        ];

        for (const [format, text] of documents) {
            const elapsed = timed(() => DocumentCodec.parse(format, text));

            expect(elapsed, `${format} ${JSON.stringify(text.slice(0, 12))}…`).toBeLessThan(1500);
        }
    });
});
