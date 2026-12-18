# Handover: step E1, spheres and heads (WRC 537 section 3), and the next 5 steps

**Date:** 2026-12-06. **PR:** #44 (branch `feat/e1-wrc537-spheres`). **Decision:** 16.
Read [AGENT-HANDOVER.md](AGENT-HANDOVER.md) first for the owner's rules; this note covers only E1 and what comes next.

---

## 1. Why E1 happened

On 2026-12-05 the owner said: "do not rely on FE so much on this empirical/WRC module, research internet and think
again." The answer was an **empirical track**, E1–E5, which takes more of each answer from the bulletin and less
from the shell FE model:

| Step | What | State |
|---|---|---|
| E1 | Spheres and heads from WRC 537 section 3 | **Done** (this note) |
| E2 | Lamé (thick-wall) pressure stress | **Done** 2026-12-06 (decision 17; HANDOVER §3.3z) |
| E3 | Kn / Kb from WRC 537 Appendix B | **Done** 2026-12-06 (decision 18; HANDOVER §3.3za) |
| E4 | Allowables by load type | **Done** 2026-12-06 (decision 19; HANDOVER §3.3zb) |
| E5 | Optional "last point of the curve" mode | **Done** 2026-12-07 (decision 20; HANDOVER §3.3zc) |

FE is unchanged. It still never changes an empirical number, and it is hidden for spheres.

---

## 2. What the user sees

- **Shell** choice at the top of the form:
  - Cylinder (as before);
  - Sphere or hemispherical head;
  - Ellipsoidal head;
  - Torispherical head (in the crown).
- **Heads** take the inside radius of curvature where the attachment meets the head.
  - Ellipsoidal: WRC 537 §3.5.3 allows the spherical method with the mean radius at the attachment.
  - Torispherical: the crown is read as a sphere of the crown radius. This is common practice, not a WRC 537 rule,
    and the page says so. It holds only for an attachment wholly in the crown, clear of the knuckle.
- **Attachments on a sphere:**

  | Attachment | Charts used |
  |---|---|
  | Nozzle, pipe trunnion | SP-n (radial load P) and SM-n (moment), chosen by γ = rm/t and τ = T/t |
  | Solid trunnion | SR-2 (P) and SR-3 (M), rigid |
  | Square lug | SR-2 / SR-3 with U = 0.875·c1/√(Rm·T) (eq. 3); shear V/(4·c1·T) |
  | Pad edge | SR-2 / SR-3 (the pad acts as a rigid attachment on the bare shell) |

- **Loads** are relabelled P, V2, V1, M1, M2, MT, with the Table 1 sign help. The stored keys stay the cylinder's
  (`Vc` = V2, `Vl` = V1, `Mc` = M1, `Ml` = M2, `Mt` = MT), so files and load cases are unchanged.
- **Results:** σx radial and σy tangential at Au … Dl; A and B on axis 2-2, C and D on axis 1-1.
- **Hidden for a sphere** (they model a cylinder): the sketch, the unrolled layout, the spacing rule, the stress map,
  the 3-D preview, the shell-FE cross-check and the FE map. A note under the vessel bar says why.
- **Examples:** "Sphere: nozzle, γ = 15, τ = 2" (SP-6/SM-6, Au 47.75 MPa) and "Ellipsoidal head: solid trunnion"
  (SR-2/SR-3, Au 151.74 MPa).
- **Report, vessel report, CSV:** a section 3 method line, sphere geometry (Rm, U, γ, τ, Dm/T, d/Dm, p·Rm/2T), the
  curve values read (figure, weight, value) and sphere limitations. The vessel report says there is no layout. The
  CSV names the columns "Tangential sy" and "Radial sx".

### Refused, with a plain reason and a fix

| Reason kind | When |
|---|---|
| `SHAPE` | a non-square lug (section 3 covers round and square only) |
| `TORSION` | torsion on a square attachment |
| `NOZZLE_GRID` | γ below 5 or above 50, or τ outside the charts for that γ |
| `U_RANGE` | U past the plotted range of a curve that is needed (the fix gives the attachment size range that works) |
| `AXES` | loads entered in global axes (the conversion is for a cylinder) |
| `INPUT` | missing or impossible geometry |
| `CURVE` | a curve could not be read (should not happen; a guard) |

### Notes the result carries

- Figure A-1 limits: Dm/T ≥ 20, d/Dm ≤ 1/3, and the thick-shell line Dm/T = 4 + 16·u with u = 1.82·U.
- §3.5.1: only the shell is checked; the nozzle wall can be higher.
- §3.3.5: the stress intensity is checked at the eight points only.
- The head notes, the trunnion note, the square note.
- Pressure: p·Rm/2T added in both directions, labelled as not part of WRC 537.
- Kn / Kb, when not 1.
- Between nozzle charts: the interpolation and the range when each chart is read on its own.

---

## 3. Where the numbers come from

- **Source:** the licensed WRC 537 (2013) PDF, SHA-256
  `698fcdc3e676e3bc6bbf710bc28ea8b666ac9511a81a0067a5d01088ae4c27b2`. **Never commit it.** On the owner's machine it
  is at `D:\CodeE\AA3-baseline\docs\emp1\WRC537_2013.pdf`; `docs/emp1/*.pdf` and `_source/` are git-ignored.
- **Extractor:** `scripts/emp1-wrc537-spherical-extract.py` (PyMuPDF), run as
  `python -I scripts/emp1-wrc537-spherical-extract.py <pdf>`. It:
  1. refuses a PDF with another hash;
  2. reads the curve-fit coefficients a…j of every column of SR-1..3, SP-1..10 and SM-1..10;
  3. reads each plotted curve from the figure's vector drawing, maps it to U and Y with the axis labels (or, for
     SR-1, SP-3, SM-3 and SM-9, whose labels are drawn, with axes read by eye), and matches each column to its curve;
  4. records each curve's plotted U range and the fit-to-curve distance;
  5. writes `src/core/emp1/emp1-wrc537-spherical-data.generated.js` (do not edit by hand).
- **Why the U range matters:** past its plotted range some fits turn negative or blow up. The calculator never reads
  a curve outside its range; it refuses instead (E5 may add an optional, labelled alternative).
- **Fit check:** the median log10 distance between fit and plotted curve is 0.0045 or less on the main curves
  (about 1%), 0.01 or less on the dashed MAX curves (not used).
- **Signs:** Table 1 (PDF page 21) and the stress equations of Tables 2 and 3 (PDF page 24) were checked on the
  rendered pages.
- **Nozzle chart grid** (γ: τ values): 5: 0.25, 1, 2, 4 · 15: 1, 2, 4, 10 · 50: 4, 10.

---

## 4. Code map

| File | What it does |
|---|---|
| `src/core/emp1/emp1-wrc537-spherical-data.generated.js` | The extracted data: per figure its load, attachment, γ, τ, pages, axes, notes and curves {coefficients, U range, dashed, fitCheck}. |
| `src/core/emp1/emp1-wrc537-spherical.js` | Core: `selectEmp1Wrc537SphCharts` (RIGID / EXACT / INTERPOLATED / OUTSIDE), `emp1Wrc537SphCurveValue` (throws outside the range), `readEmp1Wrc537SphOrdinates`, `evaluateEmp1Wrc537Spherical` (Tables 1–3), `emp1Wrc537SphStressIntensity`. Pure. |
| `src/app/wrc/wrc-sphere-calc.js` | The calculator: `deriveSphereGeometry`, `calculateWrc537Sphere`, refusals, notes, the code check (PM = p·Rm/2T), `WRC_SHELL_TYPES`, `sphereThickShellRatioLimit`. |
| `src/app/wrc/wrc-calc.js` | `deriveWrcGeometry` and `calculateWrc537` hand a sphere to the above; the two examples; global loads refused on a sphere; `wrcFeReference` is BLOCKED for spheres. |
| `src/app/wrc/wrc-panel.js` | The Shell field, field visibility by shell (`data-shell`), load relabelling, sphere chips, tier text, hidden canvas sections. |
| `src/app/wrc/wrc-report.js`, `vessel-report.js`, `src/app/project/csv-export.js` | The sphere report branches. |
| `src/app/wrc/vessel-checks.js`, `vessel-methods.js`, `vessel-model.js` | No spacing rule or footprints on a sphere; the method label "WRC 537 sphere"; the shell keys. |

**Geometry on a sphere:** `g.sphere = true`; the cylinder `gamma` and `beta` are NaN on purpose (the v1 record
forbids reusing them). The sphere's own are `nozzleGamma` and `nozzleTau`.
Rm = (OD − T)/2 for a sphere; Ri + CA + T/2 for a head.

---

## 5. How it is checked

| Check | What it holds |
|---|---|
| `scripts/wrc-sphere-check.mjs` | 1,290 coefficients equal to the transcription; every used curve positive over its range; fit distances; signs against Table 1; an independent hand sheet against the app at 8 of 8 points to 1e-9 (sphere nozzle, head trunnion, square lug with Kn 1.2, Kb 1.4, p 1.5); frozen Au 47.746652 and 151.739005 MPa; chart selection and weights; every refusal; the Figure A-1 thick-shell note; a pad at two locations; the cylinder γ = 5 case still 72.67 MPa. |
| `e2e/wrc-sphere.spec.js` | Both examples in the browser: labels, signs help, results, notes, hidden canvas, the downloaded report, a refusal, and back to a cylinder. |
| `scripts/emp1-wrc537-spherical-method-source-check.mjs` | The v1 "blocked" record is frozen as it was; the v2 record (`validation/emp1/wrc537-2013/spherical-method-source-qualification-v2.json`) gives each v1 item a state and basis; no EMP.1 full-workflow route; the data file carries the PDF hash; the PDF is git-ignored. |
| `scripts/wrc-app-status-content-check.mjs` | KI-03 eased (not closed), decision 16, the Today row, the sphere benchmark question. |

**Before the PR (2026-12-05):** full `check:all` 332 PASS, 12 KNOWN, 1 TIMEOUT
(`lafea-b01-metamorphic-route-check.mjs`: it passes alone in 3 min 19 s, over the runner's 3-minute default; not
touched by E1, see §7). All 52 existing CI e2e tests and the 2 new sphere tests passed (three needed a rerun because `check:all` was
running at the same time). `npm run build` and the bundle-size check passed. PR #44 CI: 2 of 2 green.

### What is still open for spheres

- **No outside benchmark.** The bulletin has no worked section 3 example (Table A-2 gives ratios on the older
  curves, so it cannot be reproduced). One sphere nozzle run in CAESAR II or PV Elite would close it: step 5 below.
- **Judgement, declared on the page:** interpolation between nozzle charts; the pad edge on the rigid charts; the
  torispherical crown; p·Rm/2T for pressure.
- **Off by default:** the dashed "maximum" curves of §3.5.2, a choice since `docs/HANDOVER.md` §3.3zz10.

---

## 6. The next 5 steps (proposed; each starts only on the owner's yes)

Each is its own branch and PR, merged only on the owner's words. None lets FE change an empirical number.

### Step 1. E2: Lamé (thick-wall) pressure stress (S–M): done 2026-12-06

Built as below, with the owner's choices: thin shell the default, σr not added (named in the note), PL and Pm on
the membrane stress. See HANDOVER §3.3z.


- **Why:** the app adds the thin-shell membrane stress (p·Rm/T hoop and p·Rm/2T axial on a cylinder; p·Rm/2T on a
  sphere). On a thick shell (Rm/T below about 10) the inside surface is noticeably higher than that.
- **What:** a "Pressure stress" choice:
  - thin-shell membrane (the default, so no frozen result moves);
  - Lamé at each surface.

  The Lamé option gives the u (outside) points the outside-surface value and the l (inside) points the inside
  value. Formulas:
  - cylinder: σθ = p·ri²(1 + ro²/r²)/(ro² − ri²), with σr at the surface;
  - sphere: σt = p·ri³(1 + ro³/(2r³))/(ro³ − ri³).

  The report says which was used.
- **Check:** a new check against the closed form at both surfaces; the thin-wall limit (large R/T) matching the
  membrane value; every existing frozen value unchanged with the default.
- **Needs:** the go-ahead. The owner may choose the default and whether the radial stress σr enters the stress
  intensity at the inside points.

### Step 2. E3: Kn and Kb from WRC 537 Appendix B (M): done 2026-12-06

Built as below, with Kn from eq. B.54 and Kb from eq. B.56 (h = 2T), both directions multiplied (owner's choice).
See HANDOVER §3.3za.

- **Why:** today Kn and Kb are typed by the user (default 1). Appendix B gives them from the fillet or blend
  radius and the thicknesses, which is what the licensed programs do when asked.
- **What:** an optional "From Appendix B" mode: enter the fillet radius (and whatever else Appendix B needs). The
  app computes Kn and Kb, shows them, and uses them. Typed values stay possible.
- **Source:** read Appendix B from the licensed PDF in the same way as E1: equations and their limits, with page
  locators, and a source record like the sphere v2 record. Do not use secondary copies of the formulas.
- **Check:** a hand sheet from the bulletin equations; the limits refused or warned; Kn = Kb = 1 still gives the
  frozen results.
- **Needs:** the go-ahead.

### Step 3. E4: allowables by load type (M): done 2026-12-06

Built with the owner's limits: Sustained Pm ≤ S, PL ≤ 1.5S, PL+Pb ≤ 1.5S; Occasional × k (1.2); Operating /
expansion PL+Pb+Q ≤ SPS; no type as before. See HANDOVER §3.3zb.

- **Why:** one allowable set is used for every load case. Real checks give each case a type (sustained,
  occasional, expansion/secondary) with its own limits.
- **What:** a "Load type" per load case; limits by category per type; the code check and report show the type and
  limit per case. Without a type set, the check is as today.
- **Check:** the code check per type against hand values; old files open with today's behaviour.
- **Needs:** **the owner's choice of limits** (for example ASME VIII-2 Part 5: PL ≤ 1.5S for sustained,
  PL + Pb + Q ≤ SPS for expansion, and any occasional factor). This is a decision, not a guess.

### Step 4. E5: optional "last point of the curve" mode (S): done 2026-12-07

Built for the sphere and the cylinder, as the owner chose: off by default; with it on, each curve past its plotted
range is read at its last plotted point, listed and labelled. See HANDOVER §3.3zc.

- **Why:** E1 (and the cylinder) refuse past a curve's plotted range. Some users would rather hold the curve at its
  last plotted value and see the result labelled.
- **What:** a setting, **off by default**. When on, a curve past its range is held at its last plotted point, every
  such read is listed in the result and the report as extrapolation (judgement), and the tier says so.
- **Check:** off: every frozen value and refusal unchanged. On: the held value equals the curve at its end point,
  and the warnings list each held curve.
- **Needs:** the go-ahead, and whether it applies to spheres only or to the cylinder curves too.

### Step 5. Sphere benchmark request and card (S): done 2026-12-07

Built as planned: `docs/SPHERE-BENCHMARK-REQUEST.md` (S1 nozzle on SP-6/SM-6, S2 head trunnion, S3 a nozzle between
charts), frozen with our results, and the `sphere-hand` card in Benchmarks. Waits on the owner's runs. See HANDOVER
§3.3zd.

- **Why:** the only open item for spheres is an outside benchmark.
- **What:** `docs/SPHERE-BENCHMARK-REQUEST.md` with 3 cases (the sphere nozzle example, the head trunnion, and one
  case between nozzle charts), frozen in `validation/emp1/sphere-benchmark-request/` (the lug request in
  `docs/LUG-BENCHMARK-REQUEST.md` is the model). A sphere card in the Benchmarks section showing the hand-sheet
  agreement and "outside benchmark: requested". When the owner sends results, a later step freezes them as a check.
- **Check:** the benchmark-page check re-derives the card; the request doc and JSON list the same cases.
- **Needs:** the go-ahead, then the owner's runs in CAESAR II or PV Elite.

### After these five (not proposed now)

- **8.4**, a direct solve for small shell models (KI-11). Parked behind the empirical track; it was step 5 of the
  previous plan.
- The 8-point WRC / FE table under the FE drawing (a known gap from 7.2).
- Rectangular (non-square) attachments on a sphere: WRC 537 section 3 has no method; this would need FE or
  another source.

---

## 7. Small things the next agent should know

- **`lafea-b01-metamorphic-route-check.mjs` takes about 3 min 20 s alone,** over `run-all-checks`' 180 s default,
  so on a busy machine it reports TIMEOUT. It passes. A one-line fix is to give it room in `SCRIPT_TIMEOUT` in
  `scripts/run-all-checks.mjs`, in its own small PR.
- **Run `check:all` and the e2e suite one after the other, not together.** Together, the plate and FE specs time
  out and one tab crashed.
- **Bash backslashes in python heredocs:** `\\` became `\` in some python written through the Bash tool. For
  edits that need escapes, write the python script to a file first, or use the Edit tool.
- **CRLF:** the working tree is CRLF (`core.autocrlf` true). Python edits must use `newline=''` and keep the file's
  line ending; the generated data file is LF by design.
- **The spherical v1 record is frozen.** Change the v2 record (or add a v3) instead; the check asserts both.

---

## 8. Prompt to start the next session

> You are continuing the LAFEA + Empirical/WRC app (repo reallakshman19/LAFEA-Empirical-WRC, public; local
> checkout `D:\CodeE\LAFEA and Empherical`). Read `docs/AGENT-HANDOVER.md` first, all of it, and follow its
> rules (§3) every time: a branch and PR for every change, merge only on my words, never auto-merge, ask before
> each step, plain language, keep FE and empirical apart, no client name in any committed file, no bulletin or
> CAESAR/PV Elite PDFs. Then read `docs/HANDOVER-E1-SPHERES.md`. E1 (spheres and heads, PR #44) is merged. The
> next step proposed is E2, Lamé pressure (§6 step 1). Before writing code: check out `main`, pull, confirm CI is
> green on the last merge, and tell me in a few lines what E2 will change and how it will be checked. Then wait
> for my yes.
