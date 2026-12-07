# Sphere benchmark request (step E1)

The calculator's sphere and head route (WRC 537 section 3, step E1) is checked against a hand sheet of WRC 537
Tables 2 and 3 (`scripts/wrc-sphere-check.mjs`). No other program has run the same cases yet. Three short runs in
your licensed program would give the first outside benchmark for spheres, the same way the CAESAR II case does for
nozzles on cylinders.

The cases are also in `validation/emp1/sphere-benchmark-request/sphere-benchmark-cases-v1.json`, together with our
own results, frozen on 2026-12-07 before any outside run. `scripts/wrc-sphere-check.mjs` checks that the calculator
still gives exactly those results.

## Settings for every case

- Method: **WRC 537** (not WRC 107 or 297), **spherical shell**, section 3.
- Kn = Kb = 1.0, design pressure 0 (or pressure stress switched off), corrosion allowance 0.
- Loads in the WRC 537 section 3 convention (Table 1 and Figure 1), N and N·m:
  - **+P** pushes the attachment into the shell;
  - **M1 and V1** give stress at C and D; **M2 and V2** give stress at A and B;
  - MT is torsion.
- A nozzle needs its wall thickness: the charts use γ = rm/t and τ = T/t, where rm is the nozzle's mean radius, t
  its wall and T the shell wall.

## Cases

| Case | Shell | Attachment | P (N) | V1 (N) | V2 (N) | M1 (N·m) | M2 (N·m) | MT (N·m) | What it tests |
|---|---|---|---|---|---|---|---|---|---|
| S1 | Sphere, OD 2040, T 20 | Nozzle OD 310, wall 10 (γ 15, τ 2) | −15000 | −2000 | 3000 | 4000 | −6000 | 2000 | One chart exactly (SP-6, SM-6): programs should agree closely |
| S2 | 2:1 ellipsoidal head, ID 2000, T 16, attachment at the centre (crown radius 1800) | Solid trunnion OD 168.3 | 8000 | 1000 | −1500 | −2500 | 3500 | 800 | The rigid charts (SR-2, SR-3), and a head read as a sphere (§3.5.3) |
| S3 | Sphere, OD 2040, T 20 | Nozzle OD 262.5, wall 12.5 (γ 10, τ 1.6) | −15000 | −2000 | 3000 | 4000 | −6000 | 2000 | Between the charts: what the program does where WRC 537 gives no rule |

If your program asks for the head differently for S2, a sphere of inside radius 1800 mm and wall 16 mm is the same
case.

## What to send back

For each case, the report page or pages that show:
1. the parameters the program used: U, and for a nozzle γ, τ and the chart or charts it read;
2. the stress table at the 8 points (Au … Dl), by load term if the program prints it;
3. the stress intensity at each point.

A PDF or a screenshot is fine. Report PDFs stay out of git (`validation/**/*.pdf` is ignored). Only the numbers are
frozen into a JSON reference, as with the PV Elite nozzle and the CAESAR II pages.

## What happens next

Each case becomes a frozen check: our 8-point stresses against yours.
- **S1 and S2:** every curve is read on a printed chart, so the target is a few percent, as with CAESAR II (2.0%).
- **S3:** we interpolate between charts. Read on each chart alone, our governing stress ranges from 54.35 to
  74.12 MPa. A program that reads the nearest chart could be anywhere in that range, and that difference will be
  reported, not tuned away.

Any larger difference is traced to its term and recorded, whether it comes from the chart reading, the
interpolation or a sign convention.
