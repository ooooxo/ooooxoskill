# Release Gate — pre-merge / pre-deploy discipline checklist

Run this against the diff before merge, and the relevant rows before deploy. A green build that skips the gate is **not done**. Each row maps to an iron law / hygiene heuristic; the point is to make the laws *checked*, not remembered.

## Any new endpoint

- [ ] Identity & scope come from the **token claim**, not the body/params/args (law 1).
- [ ] Carries **exactly one access declaration**; by-id routes name their scope check; any `Anonymous` / cross-scope marker has a reason and is on the pinned list (law 2).
- [ ] Every yes/no and "who" goes through the **existing judgment function** — no hand-rolled predicate, candidate lists use the same function as the gate (law 3).
- [ ] Returns the **one envelope**; conflicts use the fixed vocabulary (403 / 404 / 400 / 409 / 409+refs); no leaked exception text (law 5).
- [ ] Lists use the one pagination shape; unpaginated ones are bounded and say why.
- [ ] **Removed or renamed a response field?** Strict clients break — client change ships first or together.
- [ ] If expensive (LLM, blob, heavy query): behind a **rate-limit bucket** by user/cost.
- [ ] Input sanitized at the boundary; size-limited.

## Any new entity / schema change

- [ ] **Deletion semantics chosen** (hard vs soft) and stated in CONTEXT.md; refused deletes answer 409 + all `refs` (laws 5, 7).
- [ ] Tenant-owned table → covered by the **global tenant filter**; registered (or explicitly excluded) in every closed registry — realtime catalog, cache dependencies, etc. (laws 4, 6).
- [ ] Migration via the tool, **snapshot not hand-edited**, **additive only**; any drop/rename carries the shrink marker and the code stopped using it a release ago (law 9).
- [ ] Large backfill is a **resumable job**, not a migration.
- [ ] Permission codes renamed/split → old grants mapped in the migration, no ability lost.
- [ ] If it references blobs, the reference is in the **GC live-set** (the classic miss).
- [ ] Natural-key uniqueness is a **DB constraint**; accumulating quantities carry a concurrency token (law 8, ENFORCEMENT §4).
- [ ] Committed documents **snapshot** their basis instead of referencing live master data (hygiene 7).
- [ ] Term defined in **CONTEXT.md** with its `_Avoid_` line.

## Any new secret / config

- [ ] **Fail-fast** if missing or placeholder at startup, not at first request (law 11).
- [ ] Read through the single config point; no scattered defaults (law 8).

## Anything touching tokens / auth

- [ ] Issued through the **single mint function**; not `new Token(...)` inline; secrets compared in constant time (law 8).
- [ ] Revocation considered: epoch / per-user epoch / account-state check — not TTL alone; no cross-request cache of "what this user has" (law 12).
- [ ] Sliding-renewal / expiry behavior unchanged or ADR'd.

## Any side-effecting background work

- [ ] Registered **leader-only** (lease), not as a plain hosted service (law 10).
- [ ] Multi-instance / retry safe: **idempotency key** or natural-key guard; one open instance per rule.
- [ ] Acts as the system, attributed — never as a user, never an irreversible user-facing effect without consent (law 10 nuance).
- [ ] Opens its scope explicitly (which tenant / across with reason) — never bare (law 4).

## Any event / push / cache

- [ ] Events written to the **outbox in the same transaction**; pushes carry identity, not payload (law 6).
- [ ] Audience decided at group join by the judgment function, not per message.
- [ ] Cache sits **after** the access check, keyed by access profile; no "my …" endpoints; clock-driven values declare deadlines (hygiene 12).

## Any per-tenant behaviour / setting

- [ ] Placed by the ladder: config → extension point → optional module (hygiene 11). No tenant id/name in shared code.
- [ ] Setting declared in the **owning module** (key, default, validation); not a new column on the tenant row.
- [ ] Behaviour change in a shared module → flag, new tenants new default, old tenants switched one by one.

## Any new or changed rule

- [ ] Enforced **structurally** — pick from `ENFORCEMENT.md`; legacy violations go in a **ratchet ledger** that only shrinks.
- [ ] Added/updated in the **invariants registry**, tagged with its ADR.
- [ ] If it loosens an existing rule: it's a **narrow, guarded exception** with an ADR, not a global relaxation (hygiene 3).

## Any non-obvious decision in the diff

- [ ] **ADR section written or edited in place** (current state + Don't list), number cited in code, anchor checker green (loop RECORD/REFERENCE).
- [ ] No **retired concept** silently reintroduced (hygiene 6) — if revived, a superseding ADR exists.

## Deploy-time

- [ ] **Migrate as a separate one-shot step**, backup first; app refuses to start on an older schema (law 9).
- [ ] **Rollback path exists**: previous image kept; it works against the migrated schema (expand-only). If this release shrinks schema, it's knowingly one-way.
- [ ] **Gate on a copy of real data**: restore prod/demo into an isolated, no-egress DB; scan old → migrate + scan new → scan **old against the migrated DB**. Block on new 5xx, success→failure, or **fields that disappeared**; warn on large slowdowns. Synthetic test data doesn't find null-laden legacy rows.
- [ ] Switch with zero downtime (blue-green / rolling); jobs hand over via the lease; clients resume streams by cursor.
- [ ] Startup fail-fast passes (config, secrets, registry resolution) — a bad config fails the deploy, never reaches users.
- [ ] Token-invalidating changes (epoch bump, key rotation) have a client story (401 → re-login handled) before shipping.
- [ ] CORS / allowed-origins explicit in prod, not wildcard-by-default.

---

**How to use in review**: don't tick every box on every PR — scan to the sections the diff touches (the headers are the index) and check those. The discipline is that the relevant boxes are *checked*, not that the list is long.
