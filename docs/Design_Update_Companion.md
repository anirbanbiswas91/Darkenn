# Design Update Companion

> How to keep this documentation set **true** as the code changes. Docs that drift from reality are worse
> than no docs — agents plan against fiction. This file defines who owns what, and the small rituals that
> keep everything in sync. If you read one doc before editing docs, read this one.

## Source-of-truth map (who owns what)

Each fact has exactly **one** owner doc. Other docs link to it instead of restating it.

| Topic | Owned by | Everyone else… |
|---|---|---|
| What exists in code *right now* (live vs dormant, keys, branches) | **Repo_Current_State.md** | links to it |
| Product vision, pillars, modes, scoring policy, future roadmap | **Full_Design_Document.md** | links to it |
| Architecture, data flow, module responsibilities, Daily technical plan | **MVP_Technical_Design.md** | links to it |
| The work, broken into units + their order | **Tickets.md** | references ticket IDs |
| How to verify anything by hand | **Manual_Verification_Guide.md** | points to its §sections |
| Agent operating rules (commands, constraints, conventions) | **AGENTS.md** | links to it |
| Tech debt / drift / follow-ups | **Known_Issues_And_Followups.md** | links items by `KI-n` |
| Portable snapshot for repo-less chats | **Prompt_Context_Pack.md** | mirrors, never originates facts |
| Reusable prompts | **Codex_Prompt_Playbook.md** | — |
| Single-ticket handoff format | **Codex_Ticket_Handoff_Template.md** | — |

**Rule of thumb:** facts about *the code* live in Repo_Current_State; *intentions* live in the Design
Document; *work* lives in Tickets. If you're tempted to restate a fact, link instead.

## When you change X, update Y

| If you change… | Update… |
|---|---|
| What's wired/live (e.g. leaderboard ships, a module added/removed) | Repo_Current_State.md · Prompt_Context_Pack.md (state + module map) · the relevant ticket status in Tickets.md |
| Any CSS/JS file | the `?v=` cache-bust token (AGENTS.md rule 2) — *this is code, but it's the #1 missed step* |
| A `localStorage` key | Repo_Current_State.md (keys table) · add a migration note · Manual_Verification_Guide.md if a reset step changes |
| Build/run/deploy commands or stack | AGENTS.md · README.md · MVP_Technical_Design.md §Deployment · Prompt_Context_Pack.md |
| A gameplay rule, mode, or scoring decision | Full_Design_Document.md (decide) → MVP_Technical_Design.md (how) → Tickets.md (work) |
| A module's responsibility/exports | MVP_Technical_Design.md (module reference) · AGENTS.md module map if names change |
| Anything that leaves debt or closes it | Known_Issues_And_Followups.md (open/resolve a `KI-n`) |
| A ticket's scope/acceptance | Tickets.md · add/adjust the matching Manual_Verification_Guide.md §section |
| A new feature an agent must test | Manual_Verification_Guide.md (new §) · link it from the ticket |

## Per-PR doc checklist

Add this to the PR description for anything beyond a trivial fix:

```
- [ ] Repo_Current_State.md updated if what-exists changed
- [ ] Cache-bust ?v= token(s) bumped for every CSS/JS file touched
- [ ] Manual_Verification_Guide.md has steps for this change
- [ ] Tickets.md status moved; Known_Issues updated (opened/closed KI-n)
- [ ] Prompt_Context_Pack.md refreshed if live state or module map changed
- [ ] AGENTS.md still accurate (commands, rules, module map)
```

## Review cadence

- **Every PR:** the checklist above (lightweight).
- **Every epic boundary** (e.g. Daily mode lands): re-read Repo_Current_State.md and Prompt_Context_Pack.md
  top to bottom; move the "design drift" rows that are now resolved out of the drift table.
- **Whenever an agent gets confused:** that confusion is a doc bug. Fix the doc that should have prevented
  it, and note it in Known_Issues if structural.

## Anti-drift principles

1. **One owner per fact.** Duplication is how docs rot — link, don't copy.
2. **Present tense for the code, future tense for plans.** Don't describe unbuilt features as if they
   exist; that's what tricks agents.
3. **Date the snapshot docs.** Repo_Current_State.md and Known_Issues carry a "last verified/reviewed"
   date so readers can judge staleness.
4. **Delete confidently.** When a dormant thing is removed or a `KI-n` is fixed, prune the doc lines that
   described it. Stale "TODO" text is a trap.
5. **The code wins.** If a doc and the code disagree, the code is right and the doc is a bug — fix the doc.
