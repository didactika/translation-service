/**
 * Efficiency benchmark of the translation engine. It starts the engine image in
 * a container limited like production, feeds it blocks of invented timed
 * segments the way the worker does (as many calls at once as the engine has
 * slots, at most `ceil(slots / requests)` per request) and records, per
 * configuration and scenario, the words per second, the time of each block,
 * the busy slots, the cores used, the runnable threads and the memory of the
 * container (`sampler.py`, every 0.25 s, inside it).
 *
 *     node tools/engine-bench/bench.mjs tools/engine-bench/plans/final.json results.jsonl
 *     node tools/engine-bench/table.mjs results.jsonl
 *
 * Environment: `ENGINE_BENCH_IMAGE` (the engine image, `runtime-base` target),
 * `ENGINE_BENCH_MODELS` (a volume or folder with the converted models),
 * `ENGINE_BENCH_CPUS` (8), `ENGINE_BENCH_CPUSET` (none), `ENGINE_BENCH_MEMORY`
 * (3584m), `ENGINE_BENCH_SHIM` (a folder holding `fakecpus.so`, built from
 * `fakecpus.c`, mounted at `/shim`: a plan sets `LD_PRELOAD=/shim/fakecpus.so`
 * so that OpenMP sizes itself as on a node without a cpuset).
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lecture, texts, words } from "./corpus.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = "translation-engine-bench";
const PORT = 18391;
const TOKEN = randomBytes(24).toString("hex");
const IMAGE = process.env.ENGINE_BENCH_IMAGE ?? "translation-engine:bench";
const MODELS = process.env.ENGINE_BENCH_MODELS ?? "translation-engine-models";
const SAMPLES_DIR = mkdtempSync(path.join(tmpdir(), "engine-bench-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function call(method, route, body, urgent = false) {
    const payload = body ? Buffer.from(JSON.stringify(body)) : undefined;

    return new Promise((resolve, reject) => {
        const request = http.request({ host: "127.0.0.1", port: PORT, path: route, method, agent: false, headers: {
            authorization: `Bearer ${TOKEN}`, ...(urgent ? { "x-engine-priority": "urgent" } : {}),
            ...(payload ? { "content-type": "application/json", "content-length": payload.length } : {}),
        } }, (response) => {
            const chunks = [];

            response.on("data", (chunk) => chunks.push(chunk));
            response.on("end", () => {
                const text = Buffer.concat(chunks).toString("utf8");
                let parsed = text;

                try { parsed = JSON.parse(text); } catch { /* metrics are text */ }
                resolve({ status: response.statusCode, body: parsed });
            });
        });

        request.on("error", reject);
        request.end(payload);
    });
}

function start(config) {
    try { docker("rm", "-f", NAME); } catch { /* not there */ }

    const env = { ENGINE_TOKEN: TOKEN, ...config.env };
    const args = ["run", "-d", "--name", NAME, "--cpus", process.env.ENGINE_BENCH_CPUS ?? "8", "--memory", process.env.ENGINE_BENCH_MEMORY ?? "3584m",
        "--memory-swap", process.env.ENGINE_BENCH_MEMORY ?? "3584m", "-p", `127.0.0.1:${PORT}:8091`, "-v", `${MODELS}:/models:ro`,
        "-v", `${HERE}:/bench:ro`, "-v", `${SAMPLES_DIR}:/samples`];

    if (process.env.ENGINE_BENCH_CPUSET) args.push("--cpuset-cpus", process.env.ENGINE_BENCH_CPUSET);
    if (process.env.ENGINE_BENCH_SHIM) args.push("-v", `${process.env.ENGINE_BENCH_SHIM}:/shim:ro`);

    for (const [key, value] of Object.entries(env)) args.push("-e", `${key}=${value}`);
    args.push(config.image ?? IMAGE);
    docker(...args);
}

async function waitReady() {
    const began = Date.now();

    for (;;) {
        try {
            const answer = await call("GET", "/engine/v1/health");

            if (answer.status === 200) return (Date.now() - began) / 1000;
        } catch { /* starting */ }

        if (Date.now() - began > 300_000) throw new Error("engine never became ready");
        await sleep(250);
    }
}

let SAMPLES = "";

function samples() {
    return readFileSync(SAMPLES, "utf8").trim().split("\n").filter(Boolean).flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
}

function summarise(all, from, to) {
    const window = all.filter((sample) => sample.t * 1000 >= from && sample.t * 1000 <= to);

    if (window.length < 2) return null;

    const first = window[0];
    const last = window.at(-1);
    const seconds = last.t - first.t;
    const mean = (key) => window.reduce((sum, sample) => sum + sample[key], 0) / window.length;
    const max = (key) => Math.max(...window.map((sample) => sample[key]));
    const mib = (bytes) => Math.round(bytes / 1024 ** 2);

    return {
        seconds: +seconds.toFixed(1),
        cores: +((last.cpu_us - first.cpu_us) / 1e6 / seconds).toFixed(2),
        runnable_mean: +mean("running").toFixed(2),
        runnable_max: max("running"),
        threads: max("threads"),
        mem_max_mib: mib(max("mem")),
        mem_end_mib: mib(last.mem),
        rss_max_mib: mib(max("rss")),
        rss_end_mib: mib(last.rss),
        anon_max_mib: mib(max("anon")),
        anon_end_mib: mib(last.anon),
        file_mib: mib(last.file),
        peak_mib: mib(last.peak),
        hwm_mib: mib(last.hwm),
        throttled: last.throttled - first.throttled,
        throttled_s: +((last.throttled_us - first.throttled_us) / 1e6).toFixed(2),
    };
}

/** Cuts a request into blocks per target, like BlockPlanner for timed segments. */
function blocksOf(request, blockUnits) {
    const blocks = [];
    const units = request.items;

    for (const target of request.targets) {
        let at = 0;

        while (at < units.length) {
            let end = Math.min(at + blockUnits, units.length);

            if (request.kind === "segments" && end < units.length) {
                const floor = at + Math.ceil(blockUnits * 0.8);

                for (let cut = end; cut > floor; cut--) {
                    if (/[.?!¿¡。？！…]["'”’)\]]*$/u.test(units[cut - 1].text.trim())) { end = cut; break; }
                }
            }

            const items = units.slice(at, end);

            blocks.push({ request: request.id, source: request.source, target, kind: request.kind, items, words: items.reduce((sum, item) => sum + words(item.text), 0) });
            at = end;
        }
    }

    return blocks;
}

async function runScenario(scenario, slots) {
    const requests = scenario.requests.map((spec, id) => ({
        id, source: spec.source, targets: spec.targets, kind: spec.kind ?? "segments",
        items: (spec.kind ?? "segments") === "texts" ? texts(1000 + id, spec.source, spec.units) : lecture(1000 + id, spec.source, spec.units),
        arrive: spec.arriveMs ?? 0,
    }));
    const pending = new Map(requests.map((request) => [request.id, blocksOf(request, scenario.blockUnits)]));
    const running = new Map(requests.map((request) => [request.id, 0]));
    const done = new Map(requests.map((request) => [request.id, { first: null, last: null, blocks: 0 }]));
    const gate = scenario.gate ?? slots;
    const began = Date.now();
    const latencies = [];
    let inFlight = 0;
    let refused = 0;
    let failures = 0;
    let translatedWords = 0;
    let idleSlotMs = 0;
    let busySum = 0;
    let busyN = 0;
    let finished = false;
    let died = false;
    const watcher = (async () => {
        while (!finished) {
            const tick = Date.now();
            const metrics = await call("GET", "/metrics").catch(() => null);
            const free = metrics ? Number(/translation_engine_slots_free (\d+)/u.exec(metrics.body)?.[1] ?? 0) : 0;
            const queued = [...pending.values()].some((list) => list.length > 0);

            busySum += slots - free;
            busyN += 1;
            await sleep(100);
            if (queued && free > 0) idleSlotMs += (Date.now() - tick) * free;
        }
    })();

    await new Promise((resolve) => {
        const pump = () => {
            const now = Date.now() - began;
            const active = requests.filter((request) => request.arrive <= now && ((pending.get(request.id)?.length ?? 0) > 0 || running.get(request.id) > 0));
            const cap = Math.max(1, Math.ceil(slots / Math.max(1, active.length)));

            while (inFlight < gate) {
                const candidates = active.filter((request) => pending.get(request.id).length > 0 && running.get(request.id) < cap)
                    .sort((left, right) => running.get(left.id) - running.get(right.id) || left.id - right.id);

                if (candidates.length === 0 || died) break;

                const request = candidates[0];
                const block = pending.get(request.id).shift();

                inFlight += 1;
                running.set(request.id, running.get(request.id) + 1);

                const sent = Date.now();
                const record = done.get(request.id);

                record.first ??= sent;

                call("POST", "/engine/v1/translate", { source: block.source, target: block.target, kind: block.kind, items: block.items })
                    .then((answer) => {
                        if (answer.status === 429) {
                            refused += 1;
                            pending.get(request.id).unshift(block);
                        } else if (answer.status !== 200) {
                            failures += 1;
                            console.log(`block failed ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
                        } else {
                            latencies.push((Date.now() - sent) / 1000);
                            translatedWords += block.words;
                            record.last = Date.now();
                            record.blocks += 1;
                        }
                    })
                    .catch((error) => { failures += 1; died = true; console.log(`block error ${error.message}`); })
                    .finally(() => {
                        inFlight -= 1;
                        running.set(request.id, running.get(request.id) - 1);
                        if (inFlight === 0 && (died || [...pending.values()].every((list) => list.length === 0))) resolve();
                        else setTimeout(pump, 0);
                    });
            }

            if (inFlight === 0 && died) resolve();
            else if (inFlight === 0 && [...pending.values()].some((list) => list.length > 0)) setTimeout(pump, 200);
        };

        pump();
    });

    finished = true;
    await watcher;

    const wall = (Date.now() - began) / 1000;
    const sorted = [...latencies].sort((a, b) => a - b);
    const requestTimes = [...done.values()].filter((record) => record.last).map((record) => (record.last - began) / 1000);

    return {
        wall_s: +wall.toFixed(1),
        words: translatedWords,
        words_per_s: +(translatedWords / wall).toFixed(1),
        blocks: latencies.length,
        block_p50_s: +(sorted[Math.floor(sorted.length / 2)] ?? 0).toFixed(1),
        block_max_s: +(sorted.at(-1) ?? 0).toFixed(1),
        request_done_s: requestTimes.map((value) => +value.toFixed(1)),
        refused,
        failures,
        busy_slots_mean: +(busySum / Math.max(1, busyN)).toFixed(2),
        idle_slot_s_while_queued: +(idleSlotMs / 1000).toFixed(1),
        began,
        died,
    };
}

async function main() {
    const plan = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const output = process.argv[3];

    for (const config of plan.configs) {
        console.log(`=== ${config.name}`);
        start(config);

        const loadSeconds = await waitReady();

        SAMPLES = path.join(SAMPLES_DIR, `${config.name}.jsonl`);
        try { writeFileSync(SAMPLES, ""); } catch { /* new */ }
        docker("exec", "-d", NAME, "python", "/bench/sampler.py", `/samples/${config.name}.jsonl`);

        const capacity = (await call("GET", "/engine/v1/capacity")).body;

        await sleep(8000);

        const idleWindowStart = Date.now() - 7000;
        const base = { config: config.name, env: config.env, capacity: { slots: capacity.slots, threads: capacity.threads_per_slot, batch: capacity.batch_size }, load_s: +loadSeconds.toFixed(1) };
        const idle = summarise(samples(), idleWindowStart, Date.now());

        appendFileSync(output, JSON.stringify({ ...base, scenario: "idle-after-load", sys: idle }) + "\n");
        console.log("idle", JSON.stringify(idle));

        await call("POST", "/engine/v1/translate", { source: "es", target: "en", kind: "texts", items: [{ text: "Hola a todos." }] });
        await call("POST", "/engine/v1/translate", { source: "en", target: "es", kind: "texts", items: [{ text: "Hello everyone." }] });

        for (const scenario of plan.scenarios) {
            const repeat = scenario.repeat ?? 1;

            for (let round = 0; round < repeat; round++) {
                const result = await runScenario({ ...scenario, blockUnits: config.blockUnits ?? scenario.blockUnits ?? 400, gate: config.gate }, capacity.slots);
                const sys = summarise(samples(), result.began, Date.now());

                if (!result.died) await sleep(6000);

                const after = summarise(samples(), Date.now() - 5000, Date.now());
                const state = JSON.parse(docker("inspect", NAME, "--format", "{{json .State}}"));
                const row = { ...base, scenario: scenario.name, round, ...result, sys, idle_after: after, oom: state.OOMKilled, alive: state.Running };

                appendFileSync(output, JSON.stringify(row) + "\n");
                console.log(scenario.name, round, `wall ${result.wall_s}s ${result.words_per_s} w/s p50 ${result.block_p50_s}s peak ${sys?.peak_mib}MiB cores ${sys?.cores} run ${sys?.runnable_mean} idle-after cores ${after?.cores} runnable ${after?.runnable_mean} refused ${result.refused} fail ${result.failures} idleslot ${result.idle_slot_s_while_queued}`);

                if (!state.Running) break;
            }

            if (!JSON.parse(docker("inspect", NAME, "--format", "{{json .State}}")).Running) break;
        }

        docker("rm", "-f", NAME);
    }
}

main().catch((error) => {
    console.error(error);
    try { docker("rm", "-f", NAME); } catch { /* gone */ }
    process.exit(1);
});
