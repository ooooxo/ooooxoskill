---
name: backend-discipline
description: Backend design discipline. Use it while coding as well as for big redesigns. Reach for it whenever a backend change contains a decision. That covers adding or changing an endpoint / controller action, a table, column or migration, a delete path, a permission code or access rule, tenant / company scoping, a background job or scheduler, a cache, an event or push, a per-tenant setting or feature flag, a state machine or approval flow, idempotency or concurrency, a deploy / rollback step, writing or editing an ADR or a CONTEXT.md term, and reviewing a backend diff before merge or deploy. Phrases include 「加个接口 / 加张表 / 加字段 / 写迁移 / 删除怎么做 / 权限怎么判 / 多租户 / 跨公司 / 定时任务 / 缓存 / 推送 / 幂等 / 并发 / 状态机 / 企业开关 / 发版 / 回滚 / 写 ADR / 这样设计对吗 / review 后端」. It provides the DECIDE → RECORD → NAME → ENFORCE → REFERENCE loop and iron laws: identity from the token, a default-deny access declaration on every action, one judgment function per rule, a tenant isolation net, events only after commit, expand-only migrations, leader-only jobs, and fail-fast boot. It also covers ways to enforce rules in structure (boot self-checks, source-scanning tests, ratchet ledgers that only shrink, named escape hatches) and a gate to run before merge or deploy. Skip it for pure CRUD, copy text, or test-only changes. Stack-agnostic. Distilled from MoriiServer and Kero.Business.
---

# Backend Discipline

A methodology, not a framework. It governs **how you decide, record, name, and enforce**, so a backend stays coherent across hundreds of decisions. The output is discipline applied: a decision made deliberately, an ADR section written, a term pinned with its `Avoid`, a rule made impossible to break silently.

## Is this change a decision? (the 10-second test)

Run the loop if the diff does **any** of these. Otherwise skip it and just write the code.

- adds an endpoint, or changes who may call one
- adds a table / column, changes a delete, or writes a migration
- adds a background job, cache, event, setting, or state transition
- touches identity, tenant/company scope, money, numbering, or concurrency
- loosens an existing rule, or reintroduces something retired

## The loop

```
DECIDE → RECORD → NAME → ENFORCE → REFERENCE
```

1. **DECIDE** with `DECISION-HYGIENE.md`. Name the rejected alternatives, because a decision's value is in *why not the others*.
2. **RECORD** the decision in the ADR record (`ADR-TEMPLATE.md`): current state only, plus a **Don't** list.
3. **NAME** each new concept in `CONTEXT.md` with a tight definition and an `_Avoid_:` line (`CONTEXT-TEMPLATE.md`).
4. **ENFORCE** the rule in structure, using the cheapest mechanism that makes a violation fail loudly (`ENFORCEMENT.md`). A comment or a prompt is not enforcement.
5. **REFERENCE** the ADR number wherever the rule bites: code comment, CONTEXT entry, invariants line. A checker script keeps every cited number resolvable.

Each step you skip causes its own kind of rot. An unrecorded decision gets argued again. A concept nobody named ends up with two meanings. A rule that only lives in a comment gets broken by the third PR.

## Iron laws (full text and checks in `IRON-LAWS.md`)

1. **Identity and scope come from the verified token.** The body, query and tool arguments never widen it.
2. **Every action declares its access, and the default is deny.** Exactly one declaration per action. A missing one fails boot. Escape hatches are named and carry a reason.
3. **One judgment function per rule.** Gates, UI candidate lists, "my to-dos", notification routing and push audiences all call the same function.
4. **The tenant isolation net sits under the explicit filters.** A global filter covers every tenant-owned table, and scope has three states: in one tenant, explicitly across tenants, or unspecified, which throws.
5. **One response envelope and one conflict vocabulary.** 403 before 400, 409 for "already exists", 409 plus `refs` for "still in use". Internal error text never leaves the server.
6. **Events leave only after commit.** Use an outbox in the same transaction. Pushes carry identity only, and the client re-reads through REST.
7. **Deletion semantics are chosen per data plane.** Hard and soft delete are never mixed within one plane.
8. **Mint / sign / number through one function.** Document numbers come from an atomic sequence, never `count+1`.
9. **Migrations only add, and removal comes a release later.** Migrations run as a separate one-shot process with a backup first. The app refuses to start against an older schema.
10. **Jobs run only on the lease holder.** Retries are idempotent through keys or natural-key constraints.
11. **Fail fast at boot.** Missing config, placeholder secrets, unclosed registries and undeclared actions all throw before the first request.
12. **Revocation isn't TTL.** It needs an epoch, account-state checks on every validation, and constant-time comparison of secrets.

## Decision hygiene (full text in `DECISION-HYGIENE.md`)

Fail-safe bias · fail closed on unknowns · structure over convention · narrow, named exceptions · orthogonality · left-shift validation · retire, don't resurrect · derive, but snapshot at commitment · facts drive state · placement ladder for new needs · reuse the pipeline, don't re-judge · honest degradation.

## Durable documents

| Doc | Holds |
|-----|-------|
| `CONTEXT.md` | the shared domain language: every term with its `_Avoid_` line |
| ADR record (`docs/adr/`) | every decision in its current state, with rejected options and a retired list (`ADR-TEMPLATE.md`) |
| `CLAUDE.md` invariants | **one line per rule + ADR number**. It is an index, and the reasoning belongs in the ADR. |

How to sharpen a term while talking it through: `CONTEXT-TEMPLATE.md` §Sharpening.

## Before merge / deploy

Run the sections of `RELEASE-GATE.md` that the diff touches. A green build that skipped the gate is not done.

## Adopting this on an existing backend

Don't stop the world. Introduce each new structural rule as a **ratchet**: the check runs now, existing violations go into a debt ledger that may only shrink, and new code can't add to it (`ENFORCEMENT.md` §ratchet). For a rebuild, write CONTEXT.md first, scaffold with the laws built in, then port one system at a time. Each port that makes a non-obvious choice gets an ADR section.
