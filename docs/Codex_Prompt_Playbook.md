# Codex Prompt Playbook

> Reusable, battle-tested prompts for driving coding agents (Codex, Claude Code, Cursor, ChatGPT) on
> Darkenn — so you're not rewriting the prompt every time. Copy a block, fill the `«placeholders»`,
> paste. Agents with repo access should be told to read [AGENTS.md](../AGENTS.md) first; agents without
> it should be fed [Prompt_Context_Pack.md](Prompt_Context_Pack.md).

## How to get good results here

- **Point at the docs, don't re-explain the project.** "Read AGENTS.md and docs/Repo_Current_State.md
  first" beats pasting facts that go stale.
- **One ticket per session.** Scope creep is the main failure mode. Name the ticket ID.
- **Always restate the three non-negotiables:** no build step/deps, bump the `?v=` cache-bust token,
  branch + PR (no push to `main`).
- **Demand a manual verification step**, since there are no automated tests.
- **Ask for a diff/plan before a large change** so you can course-correct cheaply.

---

## 1. Implement a ticket

```
Read AGENTS.md, then docs/Repo_Current_State.md and the ticket «TICKET-ID» in docs/Tickets.md.

Implement only that ticket. Constraints:
- No build step, no dependencies, no framework. Vanilla ES modules only.
- Bump the relevant ?v= cache-bust token(s) in the SAME change (see AGENTS.md rule 2).
- Keep Casual-mode behaviour unchanged. Keep the pure logic modules DOM-free.
- Honour prefers-reduced-motion for any animation.

Before coding, give me a short plan: files you'll touch and the approach. Then implement.
When done, output:
1. the diff,
2. the exact manual steps to verify it (map to docs/Manual_Verification_Guide.md §«SECTION»),
3. the suggested branch name and commit message.
Do not push to main; I'll open the PR.
```

## 2. Fix a bug

```
Read AGENTS.md and docs/Repo_Current_State.md.

Bug: «what happens». Expected: «what should happen».
Repro: «steps» (start: cd darkenn && python -m http.server 8000 --bind 127.0.0.1).

Find the root cause before changing anything — show me the cause in 1–2 sentences and the file:line.
Then propose the minimal fix. Constraints: no new deps/build; bump the ?v= token if you touch CSS/JS;
add a reduced-motion path if you touch animation. Output the diff + manual verification steps + commit
message. Branch fix/«slug», no push to main.
```

## 3. Plan before building (architecture check)

```
Read AGENTS.md, docs/MVP_Technical_Design.md, and docs/Tickets.md.

I want to build «feature/epic». Don't write code yet. Produce:
- the smallest sequence of tickets (each one-session-sized) with scope + out-of-scope,
- the files each touches,
- risks and where it could break Casual mode or the pure/DOM layering,
- the manual checks that would prove each ticket works.
Match the existing ticket format in docs/Tickets.md so I can paste it in.
```

## 4. Review a diff / PR

```
Read AGENTS.md. Review this diff for Darkenn «paste diff or PR link».

Check specifically:
- Did it bump every ?v= cache-bust token it needed to? (CSS, main.js, and any ?v= imported module)
- Any new dependency, build step, or framework creep? (reject)
- Did pure modules (board/solver/puzzleGenerator/state/storage/timer) stay DOM-free?
- Reduced-motion path present for new animation?
- Accessibility: aria-* kept on interactive/status nodes?
- Did it change a localStorage key without a migration note?
- Does Casual mode still behave identically?
List issues by severity with file:line and a concrete fix. Note anything that needs a manual check.
```

## 5. Write/extend the verification steps

```
Read docs/Manual_Verification_Guide.md. For ticket «TICKET-ID», write a new §section in the same style:
numbered, browser-only, reproducible steps a human can tick off, including the console resets and
reduced-motion check where relevant. Keep it concise.
```

## 6. Refactor safely

```
Read AGENTS.md and docs/MVP_Technical_Design.md.

Refactor «target» with ZERO behaviour change. Preserve the public exports and the pure/DOM layering.
No new deps/build. Show me a before/after of the module boundaries first. Then the diff + the manual
regression checks (Manual_Verification_Guide.md Part 1) that prove behaviour is unchanged. Bump ?v=.
```

## 7. Update the docs after a code change

```
Read docs/Design_Update_Companion.md. I just changed «what changed».
Update the docs it says are affected — especially Repo_Current_State.md (what now exists/wired),
Manual_Verification_Guide.md (the check), and Known_Issues_And_Followups.md if this closes/opens an item.
Keep edits surgical; show the diff.
```

## Anti-patterns (tell the agent NOT to)

- ❌ Run `/init` or auto-generate AGENTS.md / a directory dump.
- ❌ Add React/Vite/Tailwind/webpack or any npm dependency.
- ❌ Invent `npm test` / `npm run build`.
- ❌ Push to `main`, or assume `gh` CLI exists.
- ❌ Commit a real Supabase key, or put `service_role` anywhere in client code.
- ❌ "While I'm here" edits outside the ticket's scope.
