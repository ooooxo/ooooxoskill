# Iron Laws — load-bearing rules + how to check each

Each law: the rule, *why* it's load-bearing, the concrete check, and the trap. Tag each adopted law with an ADR number in the invariants registry. How to enforce structurally: `ENFORCEMENT.md`.

## 1. Identity & scope come from the verified credential

Data range = the authenticated subject (token claims: user, tenant, current company). **Never** the body, query, or a model/tool argument.

- **Why**: input is attacker-controlled; scope from input = IDOR everywhere.
- **Check**: identity read only from claims via one helper. Tenant id accepted only in *one* agreed position (e.g. top-level `tenantId`) so the gate can see it; middleware fills it from the token when absent; mismatch → 403, never "rewrite to the token's tenant" (that makes A-displayed / B-fetched invisible).
- **Trap**: "current company/tenant" kept server-side per user — two devices flip each other. Put it in the token; switching = re-issue.

## 2. Every action declares its access; default deny

Each endpoint action carries **exactly one** declaration: `[Requires(code)]` (by-id routes also name the scope check), `[MemberOnly]`, `[SignedIn]`, or a reasoned `[Anonymous("why")]` / `[JudgedInside("why")]`. Undeclared → boot fails; reached anyway → 403. One filter evaluates declarations; actions never re-check.

- **Why**: opt-in security is forgotten on the new action; opt-out (default deny) fails closed.
- **Check**: boot self-check over all endpoints; anonymous/judged-inside lists pinned in a test.
- **Trap**: declaring on the controller and inheriting — a sensitive action added later silently inherits "open". Guard runs **before** model validation so unauthorized callers get 403, not a field-error oracle.

## 3. One judgment function per rule

Every business rule with a yes/no or a "who" has **one** function ("判据只有一支"). Gate, UI candidate dropdown, "pending for me", notification routing, approval addressing and realtime audience all call it.

- **Why**: permission/visibility copies drift without ever erroring — one copy forgets a case and leaks or mis-routes.
- **Check**: grep for re-implemented predicates (`WHERE ownerId == … OR …`, `OwnerCompanyId == current`); a test that compares consumers person-by-person.
- **Trap**: "can I act" and "who should this go to" are two faces of one rule — write them over the same primitives, and document the deliberate asymmetries (e.g. owner can always act but isn't auto-routed).

## 4. Tenant isolation: explicit filter + global net + tri-state scope

Every tenant-owned table gets a global query filter; inserting another tenant's row throws. Scope is **tri-state**: entered one tenant / explicitly across (`AcrossTenants("why")`) / unspecified → throws on touching tenant data. New scopes (jobs, background work) must say which.

- **Why**: one missing `WHERE tenantId` is a cross-customer data leak; the net catches it, the throw catches the job that forgot.
- **Check**: bare scope creation forbidden by a source-scan test; every `IgnoreQueryFilters()` / across-tenant marker on a pinned list.
- **Trap**: deleting the explicit filters "because the net exists" — background jobs and seeders run without ambient tenant. Same pattern applies one level down (company inside tenant): **unknown owner = out of scope**, never "visible to all".

## 5. One envelope, one conflict vocabulary

One shape for every response (`{code, message/error, data}`), one global exception middleware, no internal text to clients. Status semantics fixed once:

| case | answer |
|---|---|
| no permission | 403 (with a reason: not installed / no permission / suspended) |
| out of my scope by id | 404 (don't confirm existence) |
| field invalid | 400 |
| unique conflict | 409 "already exists" — DB error numbers mapped only in infrastructure |
| delete refused because referenced | 409 + `data.refs` listing **all** referrers at once (type, label, total, first N items) |

- **Check**: no controller-local try/catch-to-JSON; DB error codes appear in one file.
- **Trap**: refusing a delete one referrer at a time — user fixes one, hits the next. Say it all at once.

## 6. Events leave only after commit

Business write + outbox row in **one transaction**; a dispatcher reads the outbox. Data-change events are produced automatically from the change tracker and carry **identity only** (type + id); the client re-reads via REST. Delivery: monotonic `seq`, client resumes from `lastSeq`, too-old cursor → `resync`, dedupe by id.

- **Why**: publish-before-commit announces things that roll back; payload-bearing pushes become a second read surface that must re-implement permissions.
- **Check**: no hand-written publish for data events; audience decided when a connection **joins a group** (by the one judgment function), never per-message; no "send to connection id" in dispatch (doesn't survive multiple nodes).
- **Trap**: using the event bus for callbacks that must be consistent (approval → document state). Those go in-process, same transaction, strongly typed.

## 7. Deletion semantics chosen per data plane

Authoritative / shared / multi-actor → **hard**; mirrored / synced / single-owner → **soft** + tombstone. Business entities with history → explicit `Status` enum + soft delete; **no bitmask status**. Any exception (e.g. a plan that is wholly overwritten each save → hard-delete rows) is named in an ADR.

- **Check**: each entity's deletion stated in CONTEXT.md; a plane doesn't contain both kinds without a recorded reason.

## 8. Mint / sign / number through one function

Token issuing, secret reading, ID and document-number generation — **one** function each. Document numbers from an atomic sequence table, never `count+1`. Secret/token comparison in constant time.

- **Why**: two code paths = two sets of defaults = the day one forgets the new claim. `count+1` collides under concurrency and after deletes.

## 9. Schema changes: expand now, contract later

- Migrations are **additive**. Dropping / renaming requires an explicit marker (`[ShrinksSchema("why, retired since vX")]`) checked by a test, and ships one release **after** the code stopped using it. If the ORM still maps it (including shadow properties), first unmap (and give non-null columns a default), drop in the next release.
- Migrations run in a **separate one-shot process** before the new app starts, backing up first when there's something to run. The app refuses to start against an older schema; it never migrates itself in prod.
- Big backfills are **resumable, idempotent jobs**, not migrations.
- Squash to a baseline before migrations pile up (each carries a model snapshot); verify by diffing a schema built from the old chain vs the baseline.
- **Why**: during a rolling/blue-green switch the old version keeps serving against the new schema. Expand-only is what makes rollback possible.

## 10. Background jobs: leader-only, idempotent, attributed

Scheduled jobs run only on the instance holding a **lease** (a row with holder + expiry as concurrency token; renew often, expire fast; can't renew = stop). Only per-instance work (realtime dispatch, the lease itself) registers as a plain hosted service — pinned by a source-scan test. Retries carry idempotency keys or hit natural-key constraints. One open instance per rule (e.g. one open maintenance order per rule).

- **Why**: two instances during a deploy = every job runs twice.
- **Nuance**: system-generated work (due maintenance → work order) is fine **as the system**, attributed and idempotent. What's forbidden is the server acting *as a user* or firing irreversible user-facing effects without that user's consent at fire time.

## 11. Fail fast at boot

Missing connection string, placeholder secret, unclosed registry, undeclared action, duplicate key, schema behind code → throw before the first request. No warn-and-continue, no fallback default.

- **Corollary**: health check must actually touch the dependency (one DB query), not just "process alive".

## 12. Revocation isn't TTL

Global epoch (bump = invalidate all) + per-user/account state checked on validation (disabled/deleted = cut now) + short TTL. Long-lived streams re-validate periodically.

- **Trap**: caching "what this user may do" across requests and relying on **invalidation** to keep it right — every entry point that changes grants must clear it; miss one and it's a silent privilege window that never errors. Either cache within the request (re-judge every few seconds on long streams), or accept a **TTL-bounded** window explicitly in an ADR (e.g. positive-existence cache ≤ 60s, never cache "doesn't exist"). The bound is the guarantee, not the invalidation.

## Cross-cutting (adopt as needed)

- **Pagination has one shape** (`page` + `page_size`, default and max fixed); filters that affect rows run server-side; an unpaginated list must be bounded and say why.
- **Rate-limit buckets**: auth by IP · per-user · expensive endpoints by cost.
- **Dependencies on a whitelist**: each package states why it exists; versions in one central file.
- **Seeds create-if-missing, never correct existing data.**
- **Front-end filtering is convenience, not a barrier.**

## The invariants registry

One line per load-bearing rule + its ADR number, in CLAUDE.md (or equivalent). It is an **index**: if a row grows past a sentence or two, the detail belongs in the ADR. A registry too big to read every session stops being read — and a rule not in the registry is folklore.
