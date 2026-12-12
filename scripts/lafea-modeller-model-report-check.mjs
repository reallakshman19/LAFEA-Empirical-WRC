import assert from 'node:assert/strict';
import {modelReportHtml,reportWrcRows} from '../src/app/modeller/model-report.js';
const src={revision:3,features:[{id:'load',inputs:[]},{id:'sample-wrc',op:'wrc-screen',inputs:['load']}]};
const plan={id:'sample-wrc',load:'load',state:'ready',warning:'Review the pressure basis.'};
const entry={plan,result:{ok:true,governing:{location:'Al',label:'Nozzle base',stressIntensity:17.7023302},tier:'example',
  locations:[{id:'base',label:'Nozzle base',result:{rows:[{location:'Al',circumferential:12.21,longitudinal:3.4,shear:0,stressIntensity:17.7023302}]}}]}};
const store={source:src,plans:new Map([['sample-wrc',plan]]),entries:new Map([['sample-wrc',entry]]),stale:new Map()};
const wrcRows=reportWrcRows(src,store);
assert.equal(wrcRows[0].stress,17.7023302);
assert.deepEqual(wrcRows[0].points,[['Nozzle base','Al','12.210','3.400','0.000','17.702']]);
assert.equal(reportWrcRows(src,store,new Set(['load']))[0].stress,undefined);
assert.equal(reportWrcRows({...src},store)[0].stress,undefined);
store.stale.set('sample-wrc',2);
assert.match(reportWrcRows(src,store)[0].note,/revision 2/);
assert.equal(reportWrcRows(src,store)[0].stress,undefined);
store.stale.clear();
const html=modelReportHtml({title:'<b>&" title',revision:3,date:'2026-12-12',imageDataUrl:'data:image/png;base64,AAAA',
  drawingSvg:{side:'<svg/>',end:'<svg/>',label:'<Host>'},
  parameterRows:[{id:'wall',operation:'Shell',label:'Thickness (mm)',value:20}],wrcRows,
  assignments:[{id:'source',target:'pipe',material:'Steel & grade',thicknessMm:20}],supports:['Fixed XYZ'],pressures:['1 MPa'],readiness:['Base size: 8 mm'],limitations:['Review independently.']});
assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(m=>m[1]),['view','drawing','parameters','wrc','engineering','mesh','limitations']);
for(const s of ['&lt;b&gt;&amp;&quot; title','&lt;Host&gt;','Thickness (mm)','17.702','Review the pressure basis.','Steel &amp; grade','Fixed XYZ','1 MPa','Base size: 8 mm','Review independently.','data:image/svg+xml,%3Csvg','size:A4'])
  assert.ok(html.includes(s),s);
assert.doesNotMatch(html,/<script|data-field|tabindex|var\(--|<b>/i);
assert.doesNotMatch(modelReportHtml({title:'Local stress model',revision:3,date:'2026-12-12',imageDataUrl:'https://example.invalid/not-a-report-asset'}),/example\.invalid/);
console.log('Report order, escaping, offline assets, all point values, stale and unrelated geometry controls passed.');
