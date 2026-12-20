# Handover: modeller layout and prototype plan

> **Written 2026-12-11, before #65 was merged.** Its tasks are out of date: start from `docs/HANDOVER-PROMPT-2026-12-20.md`.
> The facts in §3 may still help, but check them against the code.

- **Date:** 2026-12-11.
- **From:** the high-effort session that reviewed #64, built #65 and wrote the prototype plan.
- **For:** the next session and the owner.
- **Repo:** reallakshman19/LAFEA-Empirical-WRC (public).
- **Checkout:** `D:\CodeE\LAFEA and Empherical`, on branch `feat/modeller-layout`.

**Start here:** read §1, §3 and §4, then do the tasks in §5 in order. Ask the owner before each step.

## 1. Where things stand

| Item | State | Where |
|---|---|---|
| PR #65: the modeller page laid out like the WRC calculator | Open, not merged. It also holds #64 and #62, so merging it merges both. The local gate passed: 73/73 modeller checks, build, bundle 399 kB of 500 kB, the drawing freeze check, the modeller e2e. CI had not started when last read. | https://github.com/reallakshman19/LAFEA-Empirical-WRC/pull/65, branch `feat/modeller-layout` |
| Prototype plan: 17 cards (MP1–MP17) for low-effort agents | Written and checked against the code. **Not committed**: an untracked file in the checkout. | `docs/modelling-tool/MODELLER-PROTOTYPE-PLAN.md` |
| This handover | **Not committed**: an untracked file. | `docs/modelling-tool/MODELLER-PROTOTYPE-HANDOVER.md` |
| The MP cards in the work-package register | **Not added yet.** | `docs/modelling-tool/work-packages.json` |
| #64's open points | Not changed yet. Google Drive links are still in `agents/PR64_workreport.md`; the repo is public and the rules forbid them. The pad question is answered in §3. | #64, and so #65 |

## 2. What this session did

1. **Layout (PR #65).** The modeller page is now one screen at 1400×900, in the WRC calculator's style:
   - one bar with the sample icons, the file actions and the edit actions;
   - the 3-D view and the drawing side by side, with the results under them;
   - help text behind a switch, and settings in a drop-down.

   A new e2e, `e2e/lafea-modeller-layout.spec.js`, guards it. Before and after screenshots: `D:/CodeE/_cache/screens/modeller-before-1400x900.jpg` and `modeller-after-1400x900.jpg`.
2. **What makes the modeller professional.** A ranking of 9 high-return and 8 medium-return features, and a "not now" list. See plan §3.
3. **The plan as cards.** Written in the same format as `LOW-EFFORT-PLAN.md`:
   - rules (§4) and shared facts (§5);
   - cards with Allow and Deny lists and criteria tables (§7);
   - the high-effort review (§8) and the prompt (§9).
4. **Fact check.** Every name and number the cards use was checked against the code, and the risky ones were run. The errors found are fixed; plan §10 lists what was checked.

## 3. Facts the next agent must know (not obvious from the code)

- **No room in the bar.** It has 25 px spare at 1400 px, and the view strip has none. New controls go in cards, Results items, the 3-D view's own toolbar or dialogs.
- **Tests count `#features button`.** Never add a button inside the feature list; MP1 uses checkboxes.
- **Hidden bodies are still clickable unless the pick filters them.** three.js raycasting ignores `visible`, and each body is a Group of meshes.
- **`select()` repaints every body `0x7baac9`.** Any colour scheme must be applied there too.
- **Edits go through `linkedFeatureChanges`** (`assembly-links.js`), as the feature form does. It keeps linked values in step, so the bore moves with the nozzle.
- **Pads count in the page's WRC screen.**
  - The panel calls `calculateWrcAttachment`, which screens the shell + pad junction and the pad edge.
  - A 120 × 10 pad on the 220 × 20 sample pipe gives *unavailable*: γ = 3.5 is below WRC 537's range of 5–300, and β = 0.525 is above 0.5. That is the method's limit.
  - `calculateWrc537`, which the samples check calls, ignores the pad fields.
- **OpenCascade code can't run in Node.** Kernel features are tested only in browser e2e.
- **`e2e/cross-app-lafea.spec.js` runs only in CI.** It needs the `.producer-upstream` checkout.
- **`work-packages.json`: insert text.** Never re-dump it with a JSON library: that reformats the whole file. `scripts/wrc-sketch-falsifier-coverage-check.mjs` checks:
  - unique ids;
  - criterion ids `<id>-ACn`;
  - effort `LOW`, `LOW-MEDIUM`, `MEDIUM` or `HIGH`;
  - `dependsOn` naming known cards;
  - check names that match `scripts/(wrc|lafea)-….mjs`.
- **Probes for re-checking** (not in the repo):
  - `D:/CodeE/_cache/scratch/template-probe.mjs` runs the MP3 template rules against the samples;
  - `D:/CodeE/_cache/scratch/pad-probe.mjs` runs the pad case.

  Run either with `node <file> "file:///D:/CodeE/LAFEA and Empherical"`.
- **Windows.**
  - The working tree is CRLF (git `autocrlf=true`).
  - Caches, Playwright output and logs go under `D:\CodeE\_cache\`.
  - A dev server named `lafea-emp-dev` may still be running on port 5180.

## 4. The owner's standing rules

- A branch and a PR for every change. Never push to `main`.
- Merge only on the owner's word. Never enable auto-merge.
- Ask before each step or phase. Use plain language.
- Keep FE and empirical apart: FE never changes an empirical number.
- The repo is public. No client name, no PDF (never the WRC bulletin or the CAESAR or PV Elite manuals), and no Google Drive links.
- Don't undo the three CI fixes:
  - `.gitattributes` `docs/emp1/*.md text eol=crlf`;
  - `build:lafea` before `check:all`;
  - `env -u GITHUB_ACTIONS` before `check:all`.

## 5. Three suggested next tasks (in this order)

### Task 1. Publish the plan as a docs-only PR · LOW effort

**Goal:** the plan, this handover and the 17 MP cards are on `main`, so a card can be handed to a low-effort agent.

1. With the owner's yes, run `git fetch origin`, then `git checkout -b docs/modeller-prototype-plan origin/main`. The two untracked files come along.
2. Add MP1–MP17 to `docs/modelling-tool/work-packages.json` with `"status": "planned"`.
   - Insert them as text before the closing `]` of `packages`, in the file's compact style. Copy the K17 entry's shape.
   - Take `allow`, `checks` and `e2e` from each card in plan §7, and `dependsOn` and `effort` from its header line.
   - `deny` is the card's own Deny list plus the standard MP deny list (top of plan §7).
   - Each criterion becomes `{ "id": "MPn-ACk", "text": "…", "falsifiable": … }`. `falsifiable` is `true` when the Falsifier column names a mutation, and `false` when it shows `—`.
   - Add the plan to `about`.
3. Check: `node scripts/wrc-sketch-falsifier-coverage-check.mjs` passes, and `node scripts/wp-scope.mjs MP1` runs.
4. Leave `docs/HANDOVER.md` out of this PR: #65 edits it too, and the two would conflict. Once both are merged, add one line to its §3.3zl pointing at the plan.
5. Commit, push, and open a PR to `main` titled "Modeller prototype plan: cards MP1–MP17". Don't merge.

**Done when:** the PR is open and CI is green.

### Task 2. Make #65 ready to merge · LOW-MEDIUM effort

**Goal:** #65 (with #64 and #62) can be merged as soon as the owner says so.

1. Read #65's CI with `gh pr checks 65`. Fix only real failures, on `feat/modeller-layout`.
2. In a commit on `feat/modeller-layout`, replace the Google Drive links in `agents/PR64_workreport.md` with plain words ("the owner's Drive folder"). Tell the owner that #64's earlier commits still hold the links, and that a squash merge keeps them out of `main`'s history.
3. Put the pad finding (§3) on the PR. Ask the owner whether *unavailable* is the right answer for a pad on this small, thick pipe. Change no code unless they decide so.
4. Ask the owner whether to merge #65, and how (squash or merge commit).

**Done when:**
- CI is green;
- no Drive link is left in the tree;
- the owner has the pad finding and the merge question.

### Task 3. Run card MP1, then review it · LOW-MEDIUM card, high-effort review

**Goal:** the first prototype card is built and merged: status marks in the feature list, and show, hide and isolate.

**Precondition:** `git log origin/main --oneline` shows both #65 ("Lay out the modeller page") and Task 1's plan. If either is missing, stop.

1. Give a low-effort agent the prompt in plan §9, with card MP1.
2. When its PR is open, review it as plan §8 says:
   - the scope (`node scripts/wp-scope.mjs MP1`);
   - every criterion, with its test and falsifier;
   - the frozen checks, unedited;
   - the layout e2e;
   - a look in the browser at 1400×900 with both samples.
3. Ask the owner to merge. Then mark MP1 `built` in the register, and go on with MP2.

**Done when:** MP1 is merged and the register says `built`.

## 6. Files

| File | What it is |
|---|---|
| `docs/modelling-tool/MODELLER-PROTOTYPE-PLAN.md` | The plan: features ranked (§3), rules (§4), cards (§7), review (§8), prompt (§9), facts checked (§10) |
| `docs/modelling-tool/LOW-EFFORT-PLAN.md` | The earlier card set (the K cards), whose format the plan copies |
| `docs/modelling-tool/work-packages.json` | The card register that `wp-scope.mjs` and the coverage check read |
| `docs/modelling-tool/MODELLER-UI-AUDIT.md` | The UI audit: #65 fixed items 1 and 5 and part of 7; #64 fixed item 4 |
| `docs/HANDOVER.md` §3.3zl | The project handover's modeller section |
| `e2e/lafea-modeller-layout.spec.js` | The one-screen guard that every card must pass unedited |
