import fs from 'node:fs';

const path='validation/emp1/wrc537-2013/spherical-method-source-qualification-v1.json';
const q=JSON.parse(fs.readFileSync(path,'utf8'));
const fail=(m)=>{throw new Error(`EMP1_WRC537_SPHERICAL_SOURCE_CHECK:${m}`)};

if(q.schema!=='emp1-wrc537-spherical-method-source-qualification/v1') fail('SCHEMA');
if(q.status!=='BLOCKED_PRIMARY_SPHERICAL_SOURCE_NOT_DIRECTLY_VERIFIED') fail('STATUS');
if(q.source?.gitBlobSha!=='ce861233928154145a9257efbbf8dbef3f5a17d1') fail('PDF_BLOB');
if(q.source?.rawPdfSha256!=='698fcdc3e676e3bc6bbf710bc28ea8b666ac9511a81a0067a5d01088ae4c27b2') fail('PDF_SHA256');
if(q.source?.connectorBinaryPayloadAvailable!==false) fail('BINARY_PAYLOAD_STATE');
if(q.source?.primaryPageInspection!=='NOT_RUN_EXECUTION_ENVIRONMENT') fail('PRIMARY_INSPECTION_STATE');
if(q.secondaryExtraction?.declaredStatus!=='NOT_READY_FOR_IMPLEMENTATION') fail('SECONDARY_STATUS');
if(q.secondaryExtraction?.authority!=='SECONDARY_OCR_RESEARCH_ONLY') fail('SECONDARY_AUTHORITY');
if(q.engineeringAuthority!==false||q.productionAuthority!==false||q.fullMethodAuthority!==false) fail('AUTHORITY_WIDENED');
if(q.authorization?.sphericalHandcalcAllowed!==false) fail('HANDCALC_WIDENED');
if(q.authorization?.sphericalProductionImplementationAllowed!==false) fail('PRODUCTION_WIDENED');
if(q.authorization?.sphericalRouteRegistrationAllowed!==false) fail('ROUTE_WIDENED');

const prohibited=new Set(q.prohibitions||[]);
for(const item of [
  'NO_CYLINDRICAL_GAMMA_OR_BETA_REUSE',
  'NO_CYLINDRICAL_TABLE5_CURVE_REUSE',
  'NO_CYLINDRICAL_ORACLE_OR_QUALIFICATION_HASH_REUSE',
  'NO_SECONDARY_CANDIDATE_EQUATION_PROMOTION',
  'NO_SPHERICAL_PRODUCTION_EVALUATOR',
  'NO_GLOBAL_EMP1C_CODE_OR_RELEASE_AUTHORITY'
]) if(!prohibited.has(item)) fail(`MISSING_PROHIBITION:${item}`);

for(const p of q.candidateSphericalSemantics?.parameters||[]){
  if(p.authority!=='UNQUALIFIED_SECONDARY_CANDIDATE') fail(`CANDIDATE_PROMOTED:${p.symbol}`);
}

if(q.authorization?.requiredNextGate!=='DIRECT_PRIMARY_SPHERICAL_PAGE_EXTRACTION_AND_INDEPENDENT_REVIEW') fail('NEXT_GATE');
// Step E1: v1 above is the frozen record from before the PDF was read. v2 records the primary extraction.
const q2=JSON.parse(fs.readFileSync('validation/emp1/wrc537-2013/spherical-method-source-qualification-v2.json','utf8'));
if(q2.schema!=='emp1-wrc537-spherical-method-source-qualification/v2') fail('V2_SCHEMA');
if(q2.supersedes!==path) fail('V2_SUPERSEDES');
if(q2.status!=='PRIMARY_EXTRACTED_WRC_CALCULATOR_SCREENING') fail('V2_STATUS');
if(q2.source?.rawPdfSha256!==q.source.rawPdfSha256) fail('V2_PDF_SHA256');
if(q2.source?.committed!==false) fail('V2_PDF_COMMITTED');
if(q2.engineeringAuthority!==false||q2.productionAuthority!==false||q2.fullMethodAuthority!==false) fail('V2_AUTHORITY_WIDENED');
if(q2.authorization?.sphericalRouteRegistrationAllowed!==false) fail('V2_ROUTE_WIDENED');
for(const item of q.requiredPrimaryClosures){
  const c=q2.closures?.[item];
  if(!c||!['CLOSED','CLOSED_WITH_DECLARED_JUDGEMENT','DEFERRED','OPEN_NO_PRIMARY_EXAMPLE'].includes(c.state)||!c.basis) fail(`V2_CLOSURE:${item}`);
}
if(q2.closures.PRIMARY_REFERENCE_NUMERICAL_EXAMPLE.state!=='OPEN_NO_PRIMARY_EXAMPLE') fail('V2_EXAMPLE_OVERCLAIMED');
const p2=new Set(q2.prohibitions||[]);
for(const item of ['NO_CYLINDRICAL_GAMMA_OR_BETA_REUSE','NO_CYLINDRICAL_TABLE5_CURVE_REUSE','NO_EXTRAPOLATION_PAST_A_PLOTTED_CURVE','NO_EMP1_FULL_WORKFLOW_ROUTE','NO_GLOBAL_EMP1C_CODE_OR_RELEASE_AUTHORITY']) if(!p2.has(item)) fail(`V2_MISSING_PROHIBITION:${item}`);
const data=fs.readFileSync(q2.source.generatedData,'utf8');
if(!data.includes(`EMP1_WRC537_SPH_SOURCE_SHA256 = '${q.source.rawPdfSha256}'`)) fail('V2_DATA_SHA');
for(const f of [q2.source.extractor,'src/core/emp1/emp1-wrc537-spherical.js','src/app/wrc/wrc-sphere-calc.js','scripts/wrc-sphere-check.mjs']) if(!fs.existsSync(f)) fail(`V2_MISSING_FILE:${f}`);
if(!fs.readFileSync('.gitignore','utf8').split(/\r?\n/).includes('docs/emp1/*.pdf')) fail('V2_PDF_NOT_IGNORED');
console.log('EMP1 WRC537 spherical source boundary: v1 frozen, v2 primary extraction for the calculator (no EMP.1 route)');
