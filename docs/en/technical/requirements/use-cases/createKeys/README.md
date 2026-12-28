---
id: UC-010
name: createKeys
title: Create keys
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.keys
requirement: RF-013
includes: 
extends: 
---

# UC-010 Create keys

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/createKeys/README.md) | [Design](../../../design/use-cases/createKeys/README.md) | [Implementation](../../../implementation/use-cases/createKeys/README.md) | [Tests](../../../implementation/use-cases/createKeys/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Operator |
| Secondary actors | The client that receives the service key; the other services that add the event keys to their files. |
| Package | Operations |
| Goal | Give a client a service key, or give the service the keys that sign and open its messages. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | `node dist/main.keys.js` (the `keys` script of the image) |
| Requirement | RF-013 |
| Domain entities | Credential, Message |

## Context

The API accepts service keys from a file, and the messages can be signed. The `keys` command of the image creates the keys, prints them and exits; it never writes a key anywhere by itself.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Operator | A key and its entry ready to paste, created without touching any running process or database. |
| Client | Receives its key once; only its Argon2id hash is kept. |
| Other services | Receive the public keys and fingerprints they need to check the signatures of the service. |

## Preconditions

- The operator can run the image of the service.

## Postconditions

- Success: The operator has the key and the entry for `AUTH_KEYS_FILE`, or the private keys of the messages and the entries for the key files of the other services.
- Failure: The command prints what is wrong, creates nothing and exits with status 1.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Runs `keys --id <id> --scopes <scopes> [--expires <date>]`. | Checks the id, the scopes against the scopes of the service and the date. |
| 2 |  | Creates a random secret and its Argon2id hash. |
| 3 | Receives the key, to give to the client once, and the entry for `AUTH_KEYS_FILE`. |  |
| 4 | Adds the entry to `AUTH_KEYS_FILE`. | The service takes the new key within `AUTH_KEYS_RELOAD_SECONDS`, without restarting. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | Runs `keys --event-keys --namespace <namespace> [--types a,b]`. | Creates an Ed25519 signing pair and an X25519 encryption pair and prints both private keys and, with their fingerprints, the entries the other services need. | End |
| A2 | 4 | The operator removes an entry from `AUTH_KEYS_FILE`. | The key stops being accepted within `AUTH_KEYS_RELOAD_SECONDS`, without restarting. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | The id is missing or not valid, there is no scope or an unknown one, or the date is not ISO 8601. | Prints the error; nothing is created; exit status 1. | End |
| E2 | A1 | The namespace is missing or not valid, or `--types` names no type. | Prints the error; nothing is created; exit status 1. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-017 | The keys created with `--event-keys` are those that sign the events of the service. |
| RN-019 | A key removed from `AUTH_KEYS_FILE` stops being accepted without restarting, within `AUTH_KEYS_RELOAD_SECONDS`. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | Only the hash of a service key is kept; a lost key is replaced, never recovered. |
| RNF-006 | Signing is configured with the keys printed here. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Only well-formed keys are read; a valid key accepted with its scopes, a changed one refused | `tests/unit/auth.spec.ts:25`, `tests/unit/auth.spec.ts:31` |
| S2 | Step 3, expiry | An expired or disabled key refused; a key stops at its expiry even while remembered | `tests/unit/auth.spec.ts:40`, `tests/integration/api-edges.spec.ts:238` |
| S3 | A2 | A key removed from the file stops being accepted without restarting | `tests/unit/auth.spec.ts:46` |
| S4 | A1 | A check without its keys, or a key file that is not a key, refused at start | `tests/unit/message-security.spec.ts:96` |
| S5 | E1 and E2 | The errors of the command | `tests/unit/keys-command.spec.ts:201` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
