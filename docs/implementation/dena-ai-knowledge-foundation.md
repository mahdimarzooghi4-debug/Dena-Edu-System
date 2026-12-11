# Dena AI knowledge foundation — candidate assembly and full-course retrieval

Baseline main 3753cd20c118f7e58df8ea0ea7adf2ce02d5466a, post-merge CI 48773200536 SUCCESS. Owner directed completion of the initial dataset and learning from authorized institute videos, and states that a model was selected previously. Exact selected model identifier/revision was not recovered from available records; this package deliberately does not choose a replacement or introduce any model-specific runtime.

## Implemented

- `npm run ai:dataset:build -- --output /existing/private-parent/new-version` assembles the existing two candidate batches into a fresh private directory outside the repository. It validates existing training record structure, rejects duplicate IDs/content, records source SHA-256, preserves source references and declared splits, produces a deterministic JSONL/hash and a separate DRAFT candidate report. Existing 36 candidate records are not approved or treated as sufficient. Source groups across train/validation are reported; no independent evaluation or training permission is inferred. Never create an approved manifest or overwrite an existing version.
- Course transcript retrieval ranks all permitted matching chunks in PostgreSQL before selecting one, rather than loading an arbitrary 100 rows. Preserves minimum two distinct matching terms, Persian letter normalization, guidance/helpful ranking, exact asset/chunk tie-break, ownership/grant conditions and entitlement recheck. No external API or cross-course indexing. Database-side tokenization uses PostgreSQL Unicode alphanumeric character classes; broader language and workload benchmarks are still required.
- Existing PostgreSQL regression extends a permitted course beyond 100 chunks, verifies relevant later video is returned and revoked video no longer answers. Candidate builder runs in Foundation CI.

## Remaining work

Recover the exact previously selected model and its revision from the owner-approved contract; do not substitute a different model. Educational and rights review, versioned approved datasets, independent evaluation data, internal ASR/transcription and video processing job lifecycle, artifact provenance, training/execution and admin model management remain separate work. Existing per-video permission is scoped to the entitled student context; it does not authorize shared model training. No student text, institute transcripts or private corpus added to shared candidate builder. The candidate builder is offline and invoked explicitly; it is not an automatic production Dataset Builder or actual learning run. No deployment until new-head checks and review.


## Model selection follow-up

Owner delegated selection; the initial baseline is now recorded in [dena-ai-model-baseline.md](dena-ai-model-baseline.md). Prior unresolved model references above are historical. The selected model is not yet trained, evaluated or activated.


## Internal transcription draft boundary

Adds a trusted in-process transcriber interface and permission-checked draft preparation. Checks exact asset, course, current institute membership, allowed owner/supervision and latest grant before adapter invocation; re-reads the exact grant and source after processing and discards stale outputs even after revoke/regrant. No text persisted, no student data used, no published transcript created, no HTTP endpoint or concrete ASR model invoked. Reuses normalized text hashing/chunk bounds from the existing manual flow. Permission event timestamps are assigned monotonically per asset while holding the existing asset lock, avoiding transaction-start timestamp inversion. Existing PostgreSQL regression covers denied processing, cross-tenant denial, valid draft, invalid/failed adapter, revoke/regrant while processing, no transcript writes, and skewed clock ordering. Durable job lifecycle, real ASR adapter, media byte integrity, cancellation, reviewed atomic publication and automatic scheduling remain outstanding. New exact-head CI required.
