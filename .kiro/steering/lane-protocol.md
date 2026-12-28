# Lane protocol (applies to every lane task)

You are one lane working in your own git worktree. The lane name is in the task prompt; its charter is .lanes/<lane>.md. Only edit folders your lane owns; add only your own section to shared files (world.config.ts, package.json scripts, registries tests).

START PROTOCOL (always, even for a fresh task)
1. Read the charter, AGENTS.md and docs/WORLD_CONTRACT.md.
2. Run: git log --oneline main..HEAD ; git status ; git diff main --stat. Read any existing code and notes this worktree already has.
3. Write a checklist in your reply: each DELIVERABLE marked done / partial / missing. Finish only what is missing or broken. Never rewrite finished work.

WORK PROTOCOL
- Work through the deliverables in order. After each one: run npm run check, fix every error and every lint warning, then commit with a clear message, then move on.
- If the same error persists after 3 attempts, stop and report the exact error. Do not work around it, do not weaken tests, do not disable lint rules.
- No new dependencies unless the task names them. Original code only.
- Do NOT create worktrees or branches, do NOT checkout other branches, do NOT push, do NOT touch the primary project folder.

DONE = every deliverable done, the VERIFY commands in the task pass, git status clean.

FINAL REPORT (always, in this order)
1. Branch name and worktree path
2. git log --oneline -6
3. git status
4. npm run check result with the test count
5. The deliverables list with pass/fail per item, and this lane's draw-call cost
6. Anything left undone and why
