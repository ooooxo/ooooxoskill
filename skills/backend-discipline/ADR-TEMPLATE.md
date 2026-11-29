# ADR Discipline + Template

An Architecture Decision Record is the durable answer to "why is it like this?". The number is the handle you cite in code, CONTEXT.md, and the invariants registry forever.

## When to write one

Write (or edit) an ADR the moment a decision is **any** of:
- non-obvious (a future reader will ask "why not the simpler thing?"),
- has **rejected alternatives** worth remembering,
- establishes or changes an **invariant**,
- opens an exception to a rule (records the narrow hole + its guard).

Don't ADR boilerplate or reversible trivia. Do ADR anything you'd re-litigate in six months.

## The rule that matters most: current state only

An ADR describes **how it is decided now**. Change a decision → **edit that ADR** in place. History lives in git.

- **Why**: append-only ADRs where each change adds an "amends NNNN" file rot fast — the amended one rarely points forward, so reading it you can't tell if it still holds; understanding a domain means walking a chain. (Observed: 191 of 343 single-file ADRs were amendments of others; one still claimed to be in force after being overturned.)
- Overturned entirely → remove the body, leave one line in a **Retired** list: `- NNNN what it said → replaced by NNNN`.
- Merging decisions → the surviving section lists absorbed numbers (`Includes NNNN, NNNN`) so old code references still resolve.
- No dates, no origin stories, no "who said what", no migration names, no "revision 1 / revision 2".

## Layout — start simple, consolidate when it grows

- **Few decisions**: one file each. **File name = 4-digit number + a SHORT topic in the project's working language** (2–8 characters/words, a noun phrase — NOT the decision sentence): `docs/adr/0078-订单外链.md`, `0036-ai-memory-plane.md`. The decision itself goes in the `#` title. No spaces, slashes or colons. Numbers never reused.
- **Many decisions (dozens+) or amendment chains appearing**: one **book per domain** — `docs/adr/<domain>.md`, a header paragraph describing the domain's current shape, then one `## NNNN short name` section per decision, and `## Retired` at the end. Numbers stay; content regroups.
- Either way: an **anchor checker** script verifies every `ADR NNNN` cited in code resolves to exactly one place (a file, a section, an `Includes` line, or a Retired line), exits non-zero otherwise, and prints the next free number. Take new numbers from it.

## The value is the Don't list

A good ADR spends more ink on *what we didn't do and why* than on the choice. The choice is obvious in hindsight; the rejected paths — especially the ones someone will propose again next quarter — are what the record is for.

## Template (one decision / one section)

Write the headings in the project's working language (e.g. 定了 / 为什么 / 别做 / 坑) and keep them identical across every ADR, so readers and scripts can find the same part in each one.

```markdown
## NNNN <short name>
Includes NNNN, NNNN            ← only if absorbed others

**Decided**
- The rule, present tense, testable. Name the class / function that holds the judgment
  (the one place a reader goes to check it).
- The invariant this creates (and its line in the registry).

**Why**
- The constraint or failure that forced it. Numbers if you have them.

**Don't**
- <the tempting alternative> — the failure it causes.
- <the shortcut someone will try> — why it leaks / drifts / can't roll back.

**Traps**                     ← optional
- Non-obvious behaviour a maintainer will trip on.
```

## Discipline checks

- **Decided** names the **structural** guard (type / boot check / scan test / constraint). A decision enforced only by comment is not done (`ENFORCEMENT.md`).
- No **Don't** entries usually means the decision wasn't examined — go back.
- Changing a rule: edit the ADR section **and** the invariants-registry line in the same change.
- Reviving a retired concept needs the ADR rewritten to argue it, never a quiet re-add (hygiene 6).
- Run the anchor checker after editing.
