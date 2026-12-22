/**
 * The words of the licence notice on the modeller page (roadmap 2.5), as the owner approved them on 2026-12-22.
 * Pure data; no DOM. Change the versions, the commit and the hash together with the kernel packages:
 * scripts/lafea-modeller-licence-notice-check.mjs compares them with what is installed.
 */
export const LINE='Exact geometry uses Open CASCADE Technology (LGPL 2.1 with the Open CASCADE exception).';
export const LINK='Licences and source';
export const TITLE='Licences and source of the local stress modeller';
export const KERNEL=Object.freeze({
  package:'replicad-opencascadejs',version:'0.23.0',file:'replicad_single.wasm',
  sha256:'2e07c45b83267b38d3102ec411fad11e7ce2ed71854084e461c5ab5fee94aaff',
  occt:'7.6.2',commit:'bb368e271e24f63078129283148ce83db6b9670a',
});
const APP='https://github.com/reallakshman19/LAFEA-Empirical-WRC';
export const ABOUT=Object.freeze([
  'This page uses the Open CASCADE Technology software library (OCCT), © Open Cascade SAS, to build exact shapes. OCCT and its use are covered by the GNU Lesser General Public License version 2.1, with the Open CASCADE exception version 1.0. OCCT comes with no warranty. Both texts are below.',
  `The library is in the file ${KERNEL.file}. It is the unmodified file from the npm package ${KERNEL.package} ${KERNEL.version}, which was built from OCCT 7.6 with the patches of the opencascade.js project.`,
]);
/** [what, words of the link, address] */
export const SOURCES=Object.freeze([
  [`OCCT ${KERNEL.occt}`,`github.com/Open-Cascade-SAS/OCCT, commit ${KERNEL.commit}`,`https://github.com/Open-Cascade-SAS/OCCT/tree/${KERNEL.commit}`],
  ['Patches and build tools','github.com/donalffons/opencascade.js','https://github.com/donalffons/opencascade.js'],
  ['Build settings of this file','github.com/sgenoud/replicad, tag v0.23.1, folder packages/replicad-opencascadejs','https://github.com/sgenoud/replicad/tree/v0.23.1/packages/replicad-opencascadejs'],
  ['This app','github.com/reallakshman19/LAFEA-Empirical-WRC',APP],
]);
export const OFFER='For at least three years from the date you received this page, we will give you, on request, the complete source code of the OCCT library in it, with the scripts used to build it, for no more than the cost of sending it. Ask by opening an issue at';
export const OFFER_LINK=Object.freeze(['github.com/reallakshman19/LAFEA-Empirical-WRC/issues',`${APP}/issues`]);
export const CHANGING='You may change OCCT, rebuild the WASM file and use it with this app in place of the one supplied: replace the file in node_modules/replicad-opencascadejs/src and run npm run build. For that purpose you may modify this app for your own use, and reverse engineer it to debug your changes.';
/** The other parts of the page: npm package, version, licence and, where the owner's wording gives it, the copyright. */
export const PARTS=Object.freeze([
  ['replicad','0.23.1','MIT','© 2023 QuaroTech Sàrl'],['replicad-opencascadejs','0.23.0','MIT','© 2023 QuaroTech Sàrl'],['three','0.170.0','MIT'],
  ['opentype.js','1.3.4','MIT'],['tiny-inflate','1.0.3','MIT'],['string.prototype.codepointat','0.2.1','MIT'],['flatbush','4.6.2','ISC'],['flatqueue','3.1.0','ISC'],
]);
