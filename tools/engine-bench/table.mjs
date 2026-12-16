import { readFileSync } from "node:fs";
const rows = process.argv.slice(2).flatMap((file) => readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)));
const out = ["| Config | Scenario | Wall s | Words/s | Block p50 s | Busy slots | Cores | Runnable | Peak MiB | Anon max MiB | Idle-after cores | OOM |", "|---|---|---|---|---|---|---|---|---|---|---|---|"];
for (const r of rows) {
    if (r.scenario === "idle-after-load") { out.push(`| ${r.config} | idle after load (${r.load_s}s) | | | | | ${r.sys?.cores} | ${r.sys?.runnable_mean} | ${r.sys?.peak_mib} | ${r.sys?.anon_max_mib} | | |`); continue; }
    out.push(`| ${r.config} | ${r.scenario} | ${r.wall_s} | ${r.died ? "OOM" : r.words_per_s} | ${r.block_p50_s} | ${r.busy_slots_mean} | ${r.sys?.cores} | ${r.sys?.runnable_mean} | ${r.sys?.peak_mib} | ${r.sys?.anon_max_mib} | ${r.idle_after?.cores ?? ""} | ${r.oom ? "yes" : ""} |`);
}
console.log(out.join("\n"));
