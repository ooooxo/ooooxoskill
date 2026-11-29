# Enforcement — how to make a rule impossible to break silently

The ENFORCE step of the loop. A rule is only as strong as the mechanism that catches its violation. Choose the **earliest** mechanism that can see the violation. In order of preference: compile → boot → test → runtime guard → review.

## The mechanisms

### 1. Type / signature
The rule cannot be expressed wrongly. Examples: a `Setting<T>(key, default, validate)` declaration instead of a raw column; a required `companyId` parameter on "find who holds this code" (no overload without it); a strongly-typed callback interface instead of an event-bus string.
- **Use when**: the wrong call site can be made unrepresentable.

### 2. Boot self-check (fail-fast)
Resolve registries and scan metadata at startup; any inconsistency throws before the first request.
- Every endpoint carries exactly one access declaration; undeclared → refuse to start.
- Registry **closure**: every member of set A is either registered or explicitly excluded, *and* every registration points at something that exists (e.g. every tenant-owned table is in the realtime catalog or on its exclusion list; every approval target type ↔ exactly one handler).
- Schema older than code → refuse to start.
- **Use when**: the rule is about how pieces are *wired*, visible from reflection / config.

### 3. Source-scanning architecture test
A test reads source files (or the compiled model) and asserts a structural property: "no `AddHostedService` except these four", "no bare `CreateScope()`", "no `string.Equals` on secrets", "Application domains only reference what the dependency baseline lists", "no tenant names in shared code".
- **Use when**: the property is syntactic and boot can't see it (call patterns, references, forbidden APIs).
- Keep the scanner dumb and the allowed list explicit in the test file. A clever scanner nobody can read gets disabled.

### 4. Database constraint
Uniqueness, foreign keys, check constraints, optimistic concurrency tokens. The DB is the only place a race can't slip past.
- Natural keys → unique index, never check-then-insert.
- Accumulating quantities (reported counts, received qty) → row version; on conflict, re-read and retry or 409.
- Derived money fields → compute at save time in one place (e.g. tax split in the save pipeline), never trust the caller's numbers.

### 5. Runtime guard at a single choke point
When the check needs live data: put it in the **one** function every path calls (save pipeline, access filter, judgment function). Throw loudly; never log-and-continue.

### 6. Review checklist
The last resort, for judgment calls only. If a review comment repeats three times, promote it to 1–5.

## Patterns that make the mechanisms work

### Ratchet — adopt a rule without stopping the world
The check goes live now; existing violations are listed in a **debt ledger** (a baseline file or a `KnownDebts` list in the test) that **may only shrink**:
- The test fails if a new violation appears *or* if a listed debt is already fixed (forces deletion of the line → the ledger can't rot).
- Pin the ledger's count in the test; adding a line requires a reason in review.
- Some classes of violation are **never** ledger-able (hard errors). Say which.
- Keep the ledger in code, not config or DB: debt is a property of the code and is removed in the same commit that fixes it.

### Named escape hatch
Every legitimate exception is an explicit, greppable marker **with a reason string**, and the set of markers is pinned in a test:
`[Anonymous("public share link")]`, `[AcrossCompanies("group summary")]`, `[AcrossTenants("platform op")]`, `IgnoreQueryFilters()` on the same line as `TenantId !=`, `[ShrinksSchema("column retired in v1.12")]`.
- Never an implicit exception (inherit from controller, absence of a marker, config flag). Implicit holes widen silently.
- The hatch opens the narrowest thing: `[AcrossCompanies]` widens *scope* but not *codes*; and it's only allowed on GET.

### Safety net under explicit code
Keep the explicit check *and* add a global net beneath it (e.g. handwritten `TenantId == x` stays; a global query filter also applies; inserting another tenant's row throws). Don't delete the explicit layer because the net exists — background jobs and seeders have no ambient context.

### One judgment, many consumers
When a rule has a gate and a list ("can I act on this?" / "who should this go to?" / "show me candidates"), all of them call one function, and a test compares them person-by-person. Divergent copies of a permission rule never error — they just leak.

### Anchor checker
A script verifies every `ADR NNNN` cited in code resolves to exactly one place in the ADR record, and prints the next free number. Run it in CI or pre-commit.

## Picking the mechanism — quick table

| The rule is about… | Use |
|---|---|
| a value's shape / required argument | type |
| wiring, registration, declarations | boot self-check |
| call patterns, references, forbidden APIs | source-scan test (+ ratchet if legacy) |
| uniqueness, races, accumulation | DB constraint / concurrency token |
| live data (scope, ownership, state) | single choke-point guard |
| taste / judgment | review — and nothing else |
