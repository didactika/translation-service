---
title: Troubleshooting
summary: The symptoms you may see, their cause and what to do, from a process that does not start to a translation that waits, fails or comes back in the wrong shape.
order: 130
---

Find the symptom in the tables, then read the short explanation below them when there is one. [Errors](page:reference/errors) lists every code with its meaning.

## Starting

| Symptom | Cause | What to do |
|---|---|---|
| A process stops at once with `The api environment is not usable:` (or `worker`, `subscriber`, `publisher`) followed by a list | A variable is missing or has a wrong value. Every problem is listed | Correct each variable named. See [Environment variables](page:reference/environment-variables) |
| The API stops with `set AUTH_KEYS_FILE, AUTH_JWT_ISSUER or both` | No way to authenticate is configured | Set the keys file, an issuer of tokens, or both |
| The API or the worker stops with `ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters` | The token file is missing, empty or too short | Create it as in [Installation](page:getting-started/installation) |
| The engine stops with the same message | The same, on the side of the engine | Give the engine the same token file |
| The engine stops with `ENGINE_MODEL is '…', which is not a model of the engine` | A name that is not one of the built-in choices | Use `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m`, `m2m100-1.2b` or `fake` |
| The engine stops with `The model … has no code for …` or `does not translate …` | A language in `ENGINE_LANGUAGES`, or in a routes file, that the model does not know | Remove it, or give its code in `tags`; see [Choose a model](page:guides/choose-a-model) |
| With Docker Compose, the API and the worker never start | The migration failed, often because `POSTGRES_PASSWORD` does not match the password in `DATABASE_URL` | Read `docker compose logs migrate` |
| The engine stays `loading` and never becomes ready | Its image does not hold the weights of the model it was told to use, and it cannot fetch them | Build the image with the model you want; do not change `ENGINE_MODEL` in the environment of an image built for another |
| A process stops with `EVENT_SIGNATURE_CHECK needs EVENT_TRUSTED_KEYS_FILE` or `EVENT_ENCRYPTION_CHECK needs EVENT_ENCRYPTION_KEY_FILE` | A check of the messages was turned on without the keys it needs | Set the file, or set the check back to `off` |
| A process stops with `EVENT_… (…) could not be read:` and a reason | The file named by one of the `EVENT_*_FILE` variables does not exist, is not valid JSON, or holds a key of another kind, such as an X25519 key in `EVENT_SIGNING_KEY_FILE` | Check the path and the content. The message names the variable and the file |

## Calling the API

| Symptom | Cause | What to do |
|---|---|---|
| `401 unauthorized` on every call | The key is wrong, revoked or expired, or the keys file could not be read | Check the key; look in the log of the API for `The keys file could not be read` |
| `403 insufficient_scope` | The credential lacks the scope named in `detail` | Use a credential with that scope |
| `429 rate_limited` | More than `RATE_LIMIT_PER_MINUTE` calls in a minute from one identity | Slow down, or raise the limit |
| `413` | The body is larger than `BODY_LIMIT_BYTES` | Split the content |
| `409 request_uuid_taken` | Another requester already used that `request.uuid` | Use another uuid |
| `404 not_found` for a translation you asked for | It was asked with another credential, or by an order | Read it with the same credential, or with `translations:read_all` |
| `503 engine_unavailable` on `/v1/routes`, `/v1/languages` or `/v1/operations/engine` | The API cannot reach the engine, or the engine refuses its token | Check `ENGINE_URL`, the network policy of the engine, and that both sides read the same token |
| `422` with the code `unauthorized` on `POST /v1/translate` | The engine refused the token of the API | Give the API and the engine the same token |
| `503 engine_busy` on `POST /v1/translate`, often | The blocks of stored translations take every slot | Give the engine more slots, or lower `WORKER_CONCURRENCY` |

## Translations that wait

| Symptom | Cause | What to do |
|---|---|---|
| Requests stay `queued` | No worker runs, or it cannot reach the database | Start a worker; read its log |
| Blocks stay `pending` and `oldest_pending_seconds` grows | The engine is full: `translation_engine_refused_full_total` grows | Give the engine more cores, or check `WORKER_CONCURRENCY` against its slots |
| Blocks are `retrying` and languages fail with `engine_unavailable` | The calls to the engine fail: it does not answer, answers with an error, or refuses the call | Read the error lines of the worker. See below |
| Events do not arrive | `EVENTS_ENABLED=false`, the publisher does not run, or it cannot reach the broker | Turn events on, start the publisher, check `RABBITMQ_URL` |
| The publisher or the subscriber cannot connect and logs a certificate error | `RABBITMQ_URL` uses `amqps://` and the certificate of the broker comes from a certificate authority the process does not trust, or names another host | Set `NODE_EXTRA_CA_CERTS` to the PEM file of that authority, and use in `RABBITMQ_URL` the host name the certificate names |
| Orders are taken but nothing happens, and the subscriber logs `Rejected the message` | The order did not pass the checks of its signature or of its sealed fields | See "Rejected messages" below |
| Events are published but your queue gets nothing | Your queue is bound to other routing keys or another exchange | Bind it to `<EVENT_NAMESPACE>.<name>` on `EVENT_EXCHANGE` |
| Orders are not taken | The AMQP property `type` of the message is missing or is not the routing key, or the routing key is wrong | Set `type` to the routing key, such as `translation.translate_content` |
| Orders are taken but nothing happens | The order does not follow its schema; the subscriber logs `Ignored the order` with the reason | Correct the order; `request.uuid` is required |
| Orders end in `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) | They could not be stored `ORDER_MAX_ATTEMPTS` times, usually because the database did not answer | Fix the database, then publish them again |

### Blocks that fail because of the engine

When a call to the engine fails because the engine does not answer, takes longer than `ENGINE_TIMEOUT_MS`, answers with an error of its own or refuses the call for a reason other than a missing route or a broken translation, the attempt is spent and the block is tried again after a random wait: up to 2 seconds after the first attempt, 4 after the second, 8 after the third, doubling each time, at most 15 minutes. The attempt that reaches `WORKER_MAX_ATTEMPTS` (10 by default) fails the language of the block with `engine_unavailable` and publishes `notification_generated`. With the default, the waits of one block add up to about 8.5 minutes on average and at most about 17 minutes, which covers a restart or an update of the engine. The worker writes one error line per failed attempt, with the code the engine gave. Common causes:

| Code in the log | Cause |
|---|---|
| `engine_unavailable` | The engine is down, restarting or unreachable |
| `unauthorized` | The token of the worker and that of the engine differ |
| `invalid_request` | The block is over a limit of the engine: `BLOCK_UNITS` above `ENGINE_MAX_ITEMS`, or `UNIT_MAX_CHARACTERS` above `ENGINE_MAX_ITEM_CHARS` |
| `engine_error` | The engine failed while translating; read its log |

Once the cause is fixed, the blocks that still have attempts go on by themselves at their next attempt. The languages that already failed do not come back: ask for them again with a new `request.uuid`. Raise `WORKER_MAX_ATTEMPTS` only if your engine takes longer than that to come back, for example on a first start that has to fetch its weights.

## Rejected messages

An order refused by the checks of its signature or of its sealed fields is acknowledged and never retried, so it does not reach `ORDER_DEAD_LETTER_QUEUE` and no event answers it: the requester of a rejected `translate_content` receives nothing. The only trace is a warning in the log of the subscriber, `Rejected the message <type> <id>: <reason>`. Find the reason in the table.

| Reason in the log | Cause | What to check |
|---|---|---|
| `it is not signed` | `EVENT_SIGNATURE_CHECK` is `require` and the order came without `x-signature-key` and `x-signature` | That the requester has `EVENT_SIGNING_KEY_FILE` set and was restarted. Use `verify` until every requester signs |
| `it is signed by an unknown key (<fingerprint>)` | The fingerprint is not among the keys of `EVENT_TRUSTED_KEYS_FILE` | That the public key of the requester is in the file and is the key it signs with now, both keys during a rotation, and that the subscriber was restarted after the file changed |
| `<name> may not sign <type>` | The key is trusted, but its `types` do not cover the type of the order | The `types` of its entry: orders to this service have types such as `translation.translate_content`, not the namespace of the requester |
| `its signature by <name> does not hold` | The body, the type or the message id changed after signing, or the signature was computed over something else | That nothing changes the message between signing and sending, and that the signature covers the canonical JSON of `{"message_id", "payload", "type"}` with the AMQP `type` and `message_id` really sent |
| `a sealed field could not be opened:` and a reason | A field came sealed, and none of the keys of `EVENT_ENCRYPTION_KEY_FILE` opens it: the variable is empty, the key is another one, or the value was cut, changed or sealed for another message or field. This service expects no sealed field | Whether the requester should seal anything for this service. If it should, check the entry of `translation` in its recipient keys file and the private key in `EVENT_ENCRYPTION_KEY_FILE` |
| `fields expected sealed came in clear:` and the fields | `EVENT_ENCRYPTION_CHECK` is `require` and a field the service expects sealed came in clear. This version expects none, so the reason does not appear with it | That the sender has the entry of `translation` in its `EVENT_RECIPIENT_KEYS_FILE` and was restarted, once a version expects sealed fields |

If the orders of a requester seem to vanish, look for this warning first. [Security](page:concepts/security) explains each check.

## Translations that fail or come back wrong

| Symptom | Cause | What to do |
|---|---|---|
| A language fails with `pair_unsupported` | No route translates the main language into it | Check `GET /v1/languages`; choose a model that covers the pair |
| Some pieces come back in their own language, counted in `untranslated` | They are in a secondary language without a route into the target language | Expected. Use a model that covers that language if you need it |
| A language fails with `translation_broken` | Every translation of a call came out broken | Look at the text: noise, repeated characters or text that is not language |
| A `done` language has entries in `review` | Those pieces came out broken twice and were left empty | Look at the original of those pieces; a repetition that the original already has is not counted as broken |
| A language fails with `content_too_large` after its blocks were done | An item of the result does not fit in one event of `EVENT_MAX_BYTES`; the failure says `An item of … bytes does not fit in an event of … bytes` | Raise `EVENT_MAX_BYTES` |
| A request stays `translating` with `waiting_for: engine_unavailable` | The engine does not answer, hangs past `ENGINE_TIMEOUT_MS`, or refuses the token; its jobs wait without spending attempts | Check the engine and `ENGINE_URL` / `ENGINE_TOKEN`; the jobs go on as soon as it answers |
| A language fails with `translation_broken` and the engine logged no error | The engine answered short, or with broken items it did not name, `BLOCK_BROKEN_RETRIES` + 1 times for one block | Check the text of the block; see [Segments and alignment](page:concepts/segments-and-alignment) |
| A language or the request fails with `engine_unavailable` | Its job ran out of attempts after errors of the engine, or waited for an engine that did not come back longer than the worker allows | See "Blocks that fail because of the engine" above; ask again once the engine works |
| Words of timed segments land one segment late or early | With NLLB-200 and M2M100 a sentence is shared among its segments by length | Use `opus-mt` for its five languages; see [Segments and alignment](page:concepts/segments-and-alignment) |
| Part of the markup of a Markdown document comes back translated | It is a construction the service does not recognise | Use a code span or block, or inline HTML |
| A sentence of a document is translated in two halves | It is written over two lines | Write each paragraph on one line |
| `409 result_not_ready` | The language is not `done` | Wait, or read its `failure` |
| `410 result_expired` | The result passed `RESULT_RETENTION_HOURS` | Ask for the translation again |
| `410 result_canceled` | The request was canceled before it ended | Ask for the translation again if you still need it |

## The engine and the machine

| Symptom | Cause | What to do |
|---|---|---|
| The engine is killed for lack of memory | `ENGINE_SLOTS` or `ENGINE_BATCH_TOKENS` set by hand too high, `ENGINE_MEMORY_SHARE` too high, or the memory figures of a routes file too low | Lower them, or give the container more memory |
| The engine plans more slots than the cores it gets | The container has no processor limit, as in the Compose file, so it counts every core of the machine | Set a processor limit, or set `ENGINE_SLOTS` and `ENGINE_THREADS_PER_SLOT` |
| In Kubernetes the engine plans 1 slot | The base limits it to 4 cores, and with 4 threads per slot that is 1 slot; the example overlay leaves `WORKER_CONCURRENCY=0`, which follows it | Expected. For more slots, raise the processor limit of the engine in your overlay |
| The engine uses about 5 of its 8 cores while it translates, and its log warns that the models hold more threads of OpenMP than visible processors | The container is restricted to a set of cores (`--cpuset-cpus`, or the static CPU manager of Kubernetes) and the models hold more threads than those cores, so OpenMP stops spinning between the steps of a batch | Give the container a CPU quota instead of a set of cores, or set `ENGINE_THREADS_PER_SLOT=1` and `ENGINE_SLOTS` to the cores; see [Efficiency of the engine](page:studies/engine-efficiency) |
| Some slots stay free while blocks wait, and the worker warns that slots stay idle | The slots of the engine are not a multiple of `ENGINE_WORKER_REPLICAS` | Make them a multiple: change `ENGINE_SLOTS` or the number of workers |
| Translations are slow and `slots_free` is often above zero | The workers ask for fewer blocks than there are slots | Raise `WORKER_CONCURRENCY` or add workers |
| The engine is slow to start | It loads its models before it is ready; each built-in model loaded in 2 to 7 seconds inside the engine | Wait for `GET /engine/v1/health` to answer `200` |
