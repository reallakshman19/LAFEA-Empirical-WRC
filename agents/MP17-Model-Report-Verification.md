# MP17: Printable model revision record

Baseline: local MP12 (`645ac23`). Use **View Result → Model report → Open report** and choose **Save as PDF** in the Windows print dialog, or download the standalone HTML.

- The report captures one immutable document, its revision and its SHA-256 of the canonical JSON. It shows only WRC results returned for that document object and case. An edited case shows its earlier revision without the earlier stress numbers. The report neither solves nor refreshes a case implicitly.
- Where available the 3D image uses the existing viewport capture without on-screen text labels, which may overlap in print. The side view and end section are the current drawing scenes rendered non-interactively in the print palette. Unbuilt or hidden 3D views and unsupported drawings are named as unavailable, not substituted with a sample.
- The report includes explicit model parameters, results and the reported WRC points, material assignments including source, support and pressure intent, the live mesh checklist, and limitations. Mesh checks and boundary intent are not solver execution or engineering certification.
- Downloaded HTML is self-contained, uses A4 print styles, escapes displayed text, and treats drawings as embedded images. It includes no active scripts or external resources.

Verification uses the compiled application in Windows Chrome. The report test opens the real print dialog and separately renders the same downloaded HTML as an A4 PDF through Chrome; the native Save as PDF click is not automated. The sample uses the production nozzle geometry, calculator and return path.

25 final Windows Chrome tests passed, including three report journeys and the integrated modeller replay. The nozzle PDF has four A4 pages; independent text extraction found the 17.702 MPa result and mesh and limitation sections. The production build, focused lint, report checks, WRC bridge and 60 unchanged drawing fingerprints passed. No GitHub CI run on this local candidate.
