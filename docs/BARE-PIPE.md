# Bare pipe on a bearing (shell indentation): hand check, shell theory and shell FE

Started 2026-12-19 on the owner's go-ahead ("ok proceed", the fourth candidate in the hand-check-and-FE survey). The
Empirical view's **Bare pipe on a bearing** sub-tab. Code in `src/app/barepipe/`; checks
`scripts/wrc-bare-pipe-{hand,series,fe}-check.mjs`; browser test `e2e/bare-pipe.spec.js`.

## Why here

This repo already had what the check needs: the LAFEA shell core (CST + DKT triangles) and the nested-dissection solve
the pipe shoe and the trunnion use, Kellogg's 1.17 line-load constant checked page by page for the shoe
(docs/PIPE-SHOE-PLAN.md §9), WRC 537's rectangular-attachment curves to compare with, and the trunnion tab's layout.

## The check (`barepipe-check.js`), since 2026-12-26

**Shell theory decides** (owner, 2026-12-26). The highest stress intensity of the series below, at the bearing's centre or
its end, bending included, is held to 0.67·Sh. The workbook's S and its own ratio stand beside it for comparison. With a
pad there is no verdict: the series takes one wall all round; the shell FE gives the stress there.

**The limit is not settled.** No source was found that gives one for this stress. The piping codes give none for a local
stress of this kind. Three are in use, and the tab works all three out:

| Limit on the highest stress intensity | Where it comes from | What speaks against it here |
|---|---|---|
| **0.67·Sh (decides)** | The CRF workbook. The same 67 % is in a public span check, [Far East Piper Reference, "Pipe support"](https://sites.google.com/site/fareastpiperreference/analysis/pipe-support), which takes it from Kellogg and Peng and calls it a safety factor of 1.5 | That check is on the **stretch** round the pipe, 0.643·F·√R / ((L + W)·t^1.5), not on its bending, which is most of what shell theory gives. So it is stricter than its source |
| 1.5·Sh | ASME VIII-2, 5.2.2.4, PL + Pb for a load that stays: this app's own rule for a sustained load at a junction ([STRESS-CATEGORIES.md](STRESS-CATEGORIES.md)). [CAESAR II's guide](https://docs.hexagonppm.com/r/en-US/CAESAR-II-Users-Guide/Version-12/332199) has the same for sustained loads (1.5·k·Smh). ASME Class 2 and 3 piping holds sustained stress to 1.5·Sh | It is on the **total**: pressure and the pipe's own bending come out of it first, and this tab has neither |
| 3·Sh | ASME VIII-2, 5.5.6 and Table 5.6, PL + Pb + Q, by analogy, as WRC 107 and 537 are used at a nozzle | The table names no bare pipe on a support, and it is a limit on a **range** of loads, not on one that stays |

0.67·Sh decides because it is the lowest and the one the check already had, so nothing is loosened. Peng and Peng's book and the
codes' own pages were not opened; the ASME paragraphs are named as the rest of this app names them.

**What it changes.** No recorded verdict changes on 0.67·Sh, and none would on the other two. The room under it does: the load a case may
carry is 3.6 to 6.5 times less than the workbook's check allowed.

| Case (bearing 100 mm by the table's W, 1,000 N, Sh 138) | Workbook S, ratio | Shell theory, ratio | Largest load: workbook, now |
|---|---|---|---|
| The workbook's example, 4 in, wall 3.05 | 8.16, 0.09 | 53.3, 0.58 | 11,334 N, 1,735 N |
| 1 in, wall 3.38 | 3.83, 0.04 | 20.8, 0.23 | 24,155 N, 4,443 N |
| 8 in, wall 3.38 | 9.54, 0.10 | 57.3, 0.62 | 9,693 N, 1,613 N |
| 12 in, wall 9.53 | 2.41, 0.03 | 10.7, 0.12 | 38,307 N, 8,673 N |
| 24 in, wall 9.53 | 3.17, 0.03 | 12.8, 0.14 | 29,137 N, 7,211 N |
| 42 in, wall 9.53 | 3.94, 0.04 | 14.4, 0.16 | 23,457 N, 6,440 N |

## The workbook's figure (`barepipe-hand.js`), for comparison

The owner's CRF workbook "Bare Pipe - Local Loading" (CRF-4-1, Stress tool box, Pipe Shell Indentation), read back from
its cached results (the .xls holds no readable formulas here):

- f = Fa / 2(L + W), N/mm: the bearing's load spread on the outline of its footprint, L along the pipe, W round it;
- S = 1.17 · f · √R / t^1.5, R = OD/2 (its table), t the effective wall;
- S ≤ 0.67 · Sh.

Its example (4 in, Tnom 3.05 mm, no tolerance, corrosion or pad, L 100 mm, W 1.778 mm, 1,000 N, Sh 138 MPa):
f = 4.9127 N/mm, S = 8.158 MPa, 0.67·Sh = 92.46 MPa, ACCEPTABLE. **Reproduced exactly** (1e-12). Its table of
W and R by size (1 to 42 in) is carried as it is; R is half the ASME B36.10 outside diameter for every size.

The effective wall is taken as (Tnom − tolerance − corrosion) + (pad − pad tolerance), as the workbook's labels read;
its example has all of these at 0, so no number confirms it.

**Where 1.17 comes from.** The workbook does not say. It is Kellogg's line-load constant (Design Manual, Piping
Mechanical, Subject 3810, p. 1 ¶2, as recorded for the shoe), and it is the long-cylinder result for a load f per unit
length spread all round a circumference: the wall bends along the pipe with M = f/(4λ), λ⁴ = 3(1 − ν²)/(R²t²), so
σ = 6M/t² = 1.5/[3(1 − ν²)]^¼ · f·√R / t^1.5 = **1.1669** · f·√R / t^1.5 at ν 0.3 (Timoshenko and Woinowsky-Krieger,
*Theory of Plates and Shells*, the long cylinder under a load along a circular section). The derivation uses the mean
radius; the workbook (and Kellogg) the outside radius.

**What the workbook does not source:** the 0.67·Sh limit (see above) and the bearing-width table (the public span check above
takes 1.5 % of the outside diameter, close to the table's widths). Kellogg's Table A (3810 pp. 4 to 7) takes
1.5·fA for a radial line load on an attachment (the shoe check applies it); the workbook leaves it out. The tab shows
that line for comparison only.

## Shell theory (`barepipe-series.js`)

Bijlaard's method (the basis of WRC 107's radial-load curves): a cylinder held round at its ends by diaphragms, the
bearing's load an even pressure on its footprint, solved by a double Fourier series, here with Morley's form of
Donnell's equation, which is accurate for every number of waves round the pipe (ovalising and beam bending included).
The pipe's beam bending between the ends is worked out by statics and taken away. It takes about 0.1 to 0.2 s in the
browser. One wall all round: not used with a pad.

## The shell FE (`barepipe-fe.js`)

The pipe as a cylindrical shell of mean radius, the wall less tolerance and corrosion, 3 outside diameters long each
side of the bearing, its end rings held round (Bijlaard's boundary), a structured grid on the unrolled shell with lines
on every footprint and pad edge, graded fine there; the pad one shell with the pipe. The bearing's load as nodal
forces towards the axis. Read: the stresses along and round the pipe at both surfaces, with the beam stress taken
away, and the stress intensity. Two mesh levels on the tab (about 9 and 17 s in Node for the example).

Three things found in the shell core while building it (measured 2026-12-19 with the core's rotation rule of the time; the
rule was repaired on 2026-12-22, docs/SHELL-NORMAL-ROTATION.md, which removes the first and most of the error in the
other two; the meshes are kept as they were benchmarked):

1. **A zero-stiffness mode.** On a structured grid round a full cylinder, every column of nodes turning about the
   round-the-pipe axis opposite to its neighbours costs no energy with this element (each curved facet has seven zero
   eigenvalues, one more than its rigid-body modes; a flat one has six). With an even number of columns it closes
   round the pipe and the factorisation fails; the shoe and the trunnion clamp the pipe ends, which holds it. The model
   always uses an odd number of lines round the pipe, so the mode cannot close.
2. **The elements round the pipe must be narrow against √(R·t).** For a load all round a pipe, R 1000, t 2: hoop
   elements 1.1·√(R·t) wide read the bending 11 % low; 0.35·√(R·t) wide, 2.7 % low. The mesh levels limit them to
   0.6, 0.4 and 0.28·√(R·t).
3. **The split of each grid cell into triangles matters.** All diagonals one way read the same band load 20 % low;
   alternating diagonals (used here), 2 % low.

With the repaired rule the FE is within 3 % of shell theory on these loads (below).

## Benchmarks

Criteria written before any benchmark run (2026-12-19, about 15:48 Muscat, in the working notes), unchanged after:

| Case | Source | Compared | Criterion | Result |
|---|---|---|---|---|
| B1 band all round a long cylinder (R 100, t 2, width √(Rt)/2) | Timoshenko & Woinowsky-Krieger, closed form for a band | FE bending stress and deflection at the centre | 3 % | Level 2: −1.3 % and −0.8 %, level 1: −2.4 % and −1.5 %, **pass** (before: −2.2, −1.9; −3.7, a miss, and −2.3 %) |
| B2 pinched cylinder with end diaphragms (R 300, L 600, t 3, E 3e6, ν 0.3, P 1) | MacNeal & Harder 1985; 1.8248e-5 (Belytschko et al. 1985, from Flügge's series) | FE deflection under the load | 5 % | −0.8 % (level 1), **pass** (before: −8.7 %, −8.1 % at level 2, −7.4 % with 88,000 unknowns, a miss) |
| B2s the same | the same | series deflection | 3 % | +0.06 %, **pass** |
| B3 band, as B1 | the same closed form | series bending and deflection | 1 % | +0.14 % and +0.30 %, **pass** |
| B4 patch 20 × 20 mm on R 100, t 2, 600 mm long | the series | FE bending stress at the patch's centre, round and along the pipe | 10 % | round −0.03 %, along −0.24 %, **pass** (before: −9.6 %, and −15.6 %, a miss) |

Added after those, with no tolerance set beforehand (frozen in the checks):

- **WRC 537's curves for a square patch** (this repo's calculator, rectangular attachment, radial load, β1 = β2 = 0.1,
  γ 50) against the series at the patch's centre on a cylinder 8 radii long: round the pipe +1.3 % (outside) and
  +3.4 % (inside), along it −4.0 % and +4.5 %. The series depends a little on the cylinder's length (outside, round the
  pipe: 200.5, 206.5, 210.2 and 216.9 MPa for 4, 6, 8 and 30 radii); WRC 537 has none.
- **The FE on the workbook's example** against the series: −1.9 % and −1.8 % (levels 0 and 1; −4.6 % and −4.3 % before), the mesh change under 1 %.
- **The example's sensitivity to the ends:** the series' stress at the bearing moves under 1 % with the ends 2 to 40
  outside diameters away.

What this means: the series and the FE now agree within 3 % on every benchmark, and the FE is the only shell answer with
a pad. The two misses recorded on 2026-12-19 had one cause, a false stiffness in the shell core on curved walls, found
and repaired on 2026-12-22 (docs/SHELL-NORMAL-ROTATION.md). The criteria were not changed.

## What it shows for the workbook's method

The workbook's example: S = 8.16 MPa. Shell theory: **53.3 MPa** at the bearing's centre, outside, almost all of it
bending round the pipe (ovalising under a narrow bearing); FE 52.3 MPa. The workbook's formula is a ring-load result
(bending along the pipe only), so it leaves that out. Against the workbook's own limit (92.46 MPa) the example still
passes on all three.

Across the table (the same bearing, 100 mm by the table's W, 1,000 N, wall 3.38 mm to 8 in and 9.53 mm from 12 in),
shell theory is 3.6 to 5.4 times the workbook's S (1 in 5.4, 12 in 4.4, 24 in 4.0, 42 in 3.6). Kellogg's 1.5 narrows
it but does not close it.

## Not done yet

- A published worked example of a bare pipe on a support with a stress result (Peng and Peng, *Pipe Stress
  Engineering*, and Smith and Van Laan, *Piping and Pipe Support Systems*, are named in practice; neither was opened).
- Which limit goes with the shell theory's stress: the owner's pick. Pressure in the check, which 1.5·Sh would need.
- A third solver for B2 and B4 (CalculiX could not be installed in this workspace).
- Friction and axial load, pressure, several load cases.
- Done in roadmap R5.2 (docs/BARE-PIPE-RECORD.md): the sketch, the bare pipe in the project file, "Input required" for a
  blank input, and the validation record with its benchmark cases (`scripts/wrc-bare-pipe-suite-check.mjs`).
