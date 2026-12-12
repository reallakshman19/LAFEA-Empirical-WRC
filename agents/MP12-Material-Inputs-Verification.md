# MP12: Reusable materials without inferred properties

Baseline: local MP4, `4e74d04`. The model's existing `material-definition` and `material-assignment` operations remain authoritative. No parallel material catalogue, grade-to-properties lookup, or WRC allowable conversion was added.

- **Model → Materials** defines and reviews editable material records. Grade/name, property source and temperature basis, modulus in MPa, and Poisson ratio are required; an unspecified density is recorded as null, not zero. The existing physically supported input range for Poisson ratio, `-1 < ν < 0.5`, is preserved. This is a numeric range check, not material qualification.
- **Assign referenced material** links a unique feature ID to a body or region. Label-only assignments do not acquire properties by coincidental name. The existing native shell assembly still copies explicitly assigned properties through its audited shell source path.
- In **Physical shell preparation** or **Cylindrical shell FE reference**, select a material to see its source, then explicitly copy E and ν, review the editable form and apply. Host and attachment are separate. Copy records are snapshots, not live references: changing the source or editing the fields never overwrites saved analysis values. For a part explicitly copied into a physical-shell study, those values and any later manual edits take precedence over its linked body material, without modifying the body assignment or native wall.
- Save/reopen and engineering export preserve the original source, source revision, and effective values. Stale and overridden copy states are reported separately. WRC inputs and solver formulas are unchanged.

The material-free nozzle engineering snapshot SHA-256 matched MP4 byte for byte (`bfe8be63b37fa75d8a153cc6dee4ceaf3cf7a69238547f1118c5d546733ddb23`). The built mesh test used explicit test-only values, not engineering defaults or certified grades.

25 distinct Windows Chrome browser tests passed: 24 against the compiled candidate and one source-module test with 24 adapter cases (12 supported, 12 explicit unsupported). Production build, focused ESLint, MP12 Node checks, existing production checks and Stage 51 coupled shell regression passed. No GitHub CI run on this local candidate.
