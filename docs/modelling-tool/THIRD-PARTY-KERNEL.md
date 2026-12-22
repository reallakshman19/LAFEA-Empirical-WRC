# Modeller third-party dependency notes

LS01-B uses [replicad](https://github.com/sgenoud/replicad/tree/v0.23.1) 0.23.1 and replicad-opencascadejs 0.23.0. The wrappers are MIT-licensed; WASM contains Open CASCADE Technology (LGPL-2.1 with OCCT exception). See [OCCT licensing](https://dev.opencascade.org/resources/licensing) and upstream [build source](https://github.com/sgenoud/replicad/tree/v0.23.1/packages/replicad-opencascadejs). The modeller page is deployed to GitHub Pages with this WASM file, so the licence applies to it. The page shows a notice, the LGPL 2.1 text, the Open CASCADE exception, links to the source and a written source offer. Keep all of them when the kernel version changes, and update the versions and commit. The exact Docker image that built the file was not recorded upstream. No legal review has been made.

The notice is in `src/app/modeller/licences/`. `scripts/lafea-modeller-licence-notice-check.mjs` fails when it no longer matches the installed packages.
