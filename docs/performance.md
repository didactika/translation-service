# Performance

What the service does with a machine, measured, and how to measure it again. The figures
below were taken on a workstation with 32 cores and 24 GiB of memory for Docker, with the
images of this version, PostgreSQL 17 and the translation engine with a model without
weights (`ENGINE_MODEL=fake`): they measure everything but the model itself, that is, what
the service adds around it.

## The control plane is not the bottleneck

40 translations asked for at once, each of 500 timed segments into three languages
(60,000 segment translations), with one API, one worker (`WORKER_CONCURRENCY=4`,
`BLOCK_UNITS=50`) and one engine:

| Figure | Value |
|---|---|
| The 40 requests accepted | 682 ms |
| All 40 completed (plan, 1,200 blocks, 120 assemblies, events) | 47 s |
| Segment translations per second, without the model | about 1,275 |
| Memory of the API, the worker and the engine after the run | 104 MiB, 198 MiB, 24 MiB |

With real models the speed is that of the models on the cores the engine has; the service
adds a few milliseconds per block.

## The engine

| Figure | Value |
|---|---|
| Image without models | 613 MB; the release image adds the converted models of its catalogue |
| Full engine | Answers `429` with `Retry-After` at once; the block waits without spending an attempt |

## How to measure

```bash
docker compose -f etc/compose/docker-compose.yaml up -d          # or any deployment
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… COUNT=40 SEGMENTS=500 TARGETS=en,fr,pt \
  node tools/bench.mjs
```

It prints how long the requests took to be accepted and to complete, and the segment
translations per second. `GET /v1/operations/metrics` gives the average time of each call
to the engine, and `GET /v1/operations/engine` its slots.
