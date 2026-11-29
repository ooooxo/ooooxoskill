# Decision Hygiene — the reflexes that keep a backend coherent

How each non-trivial call gets made. Each heuristic: the rule, the failure it prevents, a worked example.

## 1. Fail-safe bias

When an action is **irreversible** (delete, send, charge) and its trigger is **fuzzy** (similarity score, AI judgment, NL match), bias *structurally* toward not acting.

- Use fuzzy matching only to **find candidates**; require **exact match** (or human confirm) to **act**.
- A wrong guess must be a **NO-OP**, not a wrong deletion.
- **Example**: "forget what I told you about X" — recall candidates by embedding (fuzzy), then delete only on *exact original-text* match. AI points at the wrong row → nothing deleted. Two-layer fail-safe: prompt-unsure → treat as independent; no model available → fall back to pure cosine and **never delete**.
- **Anti-example**: deleting on a cosine ≥ 0.92 threshold. Fuzzy + irreversible = eventual wrong delete.

## 2. Structure > prompt / convention

A soft rule (comment, prompt instruction, "we agreed to…") that has been violated **three times** must be moved into structure: a type, a guard, a converter, a unique constraint, a startup check.

- **Why**: soft rules degrade. Reviewers miss them; new code doesn't know them; prompts get edited.
- **Example**: "never write the *other*-person nickname into the *self* address slot." Prompt fences failed three times → add a hard guard in the writer that rejects any value matching a known friend remark. Structure caught what three prompt revisions couldn't.
- **Move**: when you catch yourself writing "remember to…", stop and ask "what would make forgetting impossible?" The mechanism menu is `ENFORCEMENT.md`.

## 3. Narrow exception + guards (not a broad loosening)

When a real case forces breaking a rule, open the **narrowest possible hole**, fence it with explicit guards, and record both in an ADR. Never relax the rule globally to fit one case.

- **Example**: "synced data is append-only, never re-checked for duplicates" — but one list-append flow genuinely needs a pre-check. Solution: a *narrow* precheck that fires **only when the user names a specific collection**; event-stream writes still never dedup. The general rule stands; the exception is bounded and guarded.
- **Tell**: if your fix changes a rule's behavior for cases it wasn't about, it's too broad. Shrink it.
- **Shape**: the hole is a **named marker with a reason string** (`[AcrossCompanies("group summary")]`), pinned on a list in a test, never an implicit gap or a config flag (`ENFORCEMENT.md` §named escape hatch).

## 4. Orthogonality — never let two meanings share one field

Distinct concerns get distinct slots / columns / namespaces. If one column must carry two meanings, that duality is documented **loudly** and guarded — but prefer splitting.

- **Examples**: *self-address* vs *other-address* are opposite directions → two slots, never cross-write. *Calendar* (looked at) vs *alarm* (fires at you) → two entities, not one with a flag. *Real name* vs *preferred calling* → two slots, coexist.
- **Failure it prevents**: a field overloaded with two meanings produces a bug class that no amount of careful reading fixes, because the data itself is ambiguous.

## 5. Left-shift validation (boot > request > prod)

Push every failure to the earliest point it can be detected: compile-time > startup > first request > production.

- Parse config and resolve registries at **startup** so a typo or duplicate fails the deploy.
- Validate the *shape* of extension points (tool tables, skill manifests) at boot.
- **Why**: an error that can only surface in prod *will* surface in prod, at the worst time.

## 6. Retire, don't resurrect

A retired concept/word is **pruned**. It never silently reappears. To bring it back: `git revert` + a *superseding* ADR that argues the reversal — not a quiet re-add.

- **Why**: zombie concepts (re-added retired words, half-revived features) create two mental models of the system at once. The ADR trail is the only source of "is this alive?".
- **Check**: retired words live in CONTEXT.md `_Avoid_` lists; a PR reintroducing one needs an ADR or it's rejected.

## 7. Derive, but snapshot at commitment

Anything computable from raw facts (counts, stages, digests, display strings) is **derived**, not stored. **Except at commitment points**: when a document is issued / released / approved, it freezes the basis it was issued against (process steps, product header, price, flow version) as its own snapshot. Later edits to the master data must not rewrite history.

- **Why**: a stored derived value can disagree with its source; a live reference from a committed document lets a master-data edit silently change what was agreed.
- **Test**: "if the source changes tomorrow, should this record change?" Yes → derive. No → snapshot at commit.
- **Boundary**: what the server must arbitrate (authoritative tallies, locked month-end figures) is stored; presentation never is. A period that is still open is computed live; locking it writes the snapshot.

## 8. Honest degradation

When data/context is genuinely missing, **say so** — never fabricate to look complete. Choose the failure direction deliberately: **fail-open** for availability where safe (a DB blip shouldn't lock out all valid users), **fail-closed** for security (an unverifiable token is rejected).

- **Example**: subject-existence check caches only *positive* existence (60s), never caches "doesn't exist"; on DB timeout it fails **open** (the request already passed signature validation, downstream writes fail anyway). One transient read never locks out the whole user base.

## 9. Fail closed on unknowns

When the input to a safety decision is missing or ambiguous, the answer is **no**: empty owner → out of scope; empty operator list → deny everyone; lease not renewed → stop the jobs; cannot determine current company → refuse to create the document; topic name not recognised → not subscribed (reported back, not guessed).

- **Anti-example**: "owner is null, so show it to everyone" / "fall back to the whole tenant". The fallback is the leak.
- **Distinguish from §8**: fail-open is only for availability of an *already-verified* request; anything that widens access fails closed.

## 10. Facts drive state; humans only do what facts can't

A status that follows from facts (order stage from work completion, delivery, payment) is **recomputed by one function** from those facts; people can only do what facts can't express (cancel, override with reason). Same for numbers produced with AI: **the system computes the numbers, the model only writes the rationale**.

- **Why**: a hand-set status and the facts disagree within a week; a model-produced number can't be audited.

## 11. Placement ladder for a new need

Decide where a new requirement lives, in order: existing module + **configuration** → existing module opens an **extension point**, the difference lives in an optional module → **new optional module**, off by default, depending only on the core's public ports → when a **second** tenant needs it, promote and generalize.

- **Never**: branch on tenant id/name in shared code; fork per customer; delete one tenant's feature to simplify the core for another.
- Behaviour changes in shared modules: per-tenant flag, new tenants get the new default, old tenants keep the old until switched, then delete the old branch (with a deadline).
- Settings are declared by the **owning module** (`key, default, validation`), stored only as overrides; the core never knows module settings.

## 12. Reuse the pipeline, don't re-judge

When building a composite path (batch endpoint, aggregator, assistant tool, export), route each part **through the existing pipeline** (loopback with the original credential, same access filter) instead of re-implementing the checks inside the composite.

- **Example**: a batch-read endpoint that replays each GET through the full middleware stack contains zero access logic — so it can't drift from it.
- **Same idea for caches**: cache **after** the access check, keyed by the caller's **access profile** (codes + scope + current company), dependencies captured automatically from the tables actually read; never cache "my …" endpoints; values driven by the clock declare a deadline. Fix the slow query first — a cache is not a cover-up.

## The meta-rule

Every one of these trades a little short-term convenience for a structural guarantee. That trade is the methodology. When a decision feels like it's "probably fine", that's the signal to apply a heuristic and make it *provably* fine — or record (ADR) why the cheap path is acceptable here.
