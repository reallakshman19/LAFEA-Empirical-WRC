# Basis documents

The published documents this app's methods come from. They are copyright, and this repository is public, so the files stay
on the owner's PC: `.gitignore` leaves out everything in this folder except this list. A fresh clone has only the list.

| File in this folder | What it is | Used for |
| --- | --- | --- |
| `WRC537_2013.pdf` | WRC Bulletin 537 (2013), 194 pages | Every WRC 537 stress: cylinders (§4), spheres and heads (§3), and Kn and Kb (Appendix B) |
| `WRC537_Hemisphere_Nozzle_Guide.pdf` | "Engineering Practices with WRC 537 Hemispherical Nozzle Evaluations", 20 pages | The worked sphere example and the options in HANDOVER §3.3zz7 to §3.3zz11, and §3.3zz13 |
| `CAUx_2017_WRC01f.pdf` | "Exploring WRC Modules in CAESAR II" (2017), 41 slides | The CAESAR II benchmark (`docs/emp1/EMP1_CAUX_2017_WRC01F_PP24_31_BENCHMARK.md`) |
| `kellogg-3810/page-01.png` to `page-13.png` | Kellogg, Subject 3810, 13 pages | The pipe shoe's local stress (HANDOVER §3.3zz2) |

## Kept elsewhere

- The owner's pipe-shoe workbook stays in `validation/`, also ignored by git.
- The CAESAR II and PV Elite reports are not in the repository; only numbers taken from them are.

## Not on file

The pipe shoe's allowable and yield stresses came from that workbook, which names ASME B31.3-2014 Table A-1 and ASME II-D as
its sources. Neither was available, so those tables have not been checked against the code itself.

Where the bulletin and the guide differ, the bulletin decides. Where the bulletin and the app differ, HANDOVER says so.
