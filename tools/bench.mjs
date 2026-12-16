/**
 * Asks a running deployment for COUNT translations at once, each of SEGMENTS
 * timed segments into TARGETS languages, and waits until every one is
 * completed, then prints how long it took and how many segments per second of
 * clock that is, counting every target language.
 *
 *     BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… COUNT=40 SEGMENTS=500 TARGETS=en,fr,pt node tools/bench.mjs
 */
const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const token = process.env.TOKEN ?? "";
const count = Number(process.env.COUNT ?? 40);
const segments = Number(process.env.SEGMENTS ?? 500);
const targets = (process.env.TARGETS ?? "en,fr,pt").split(",");
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
const run = `bench-${Date.now()}`;

if (!token) {
    process.stderr.write("Set TOKEN\n");
    process.exit(1);
}

const items = Array.from({ length: segments }, (_, index) => ({ start_ms: index * 3000, end_ms: index * 3000 + 2500, text: `Esta es la frase número ${index} de la sesión de ejemplo.` }));
const started = Date.now();

await Promise.all(Array.from({ length: count }, async (_, index) => {
    const response = await fetch(`${base}/v1/translations`, { method: "POST", headers, body: JSON.stringify({ request: { reference: `${run}-${index}` }, source_language: "es", target_languages: targets, content: { type: "segments", items } }) });

    if (response.status !== 201) throw new Error(`Asking answered ${response.status}`);
}));

const accepted = Date.now() - started;
let done = 0;

while (done < count) {
    await new Promise((resolve) => setTimeout(resolve, 250));

    let cursor = null;

    done = 0;

    do {
        const page = await (await fetch(`${base}/v1/translations?status=completed&limit=200&cursor=${cursor ?? ""}`, { headers })).json();

        done += page.data.filter((item) => item.reference?.startsWith(run)).length;
        cursor = page.pagination.nextCursor ?? null;
    } while (cursor);

    if (Date.now() - started > 3_600_000) throw new Error(`Only ${done} of ${count} completed in an hour`);
}

const total = (Date.now() - started) / 1000;

process.stdout.write(`${JSON.stringify({ requests: count, segments_each: segments, targets: targets.length, accepted_ms: accepted, total_seconds: total, segments_per_second: Math.round(count * segments * targets.length / total) })}\n`);
