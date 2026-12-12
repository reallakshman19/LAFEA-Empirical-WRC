import { failedUpstream } from './geometry-status.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>Number.isFinite(value)?value.toFixed(3):'—';
const cell=value=>'<td>'+escape(value)+'</td>';
function table(headers,rows){
  return '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+r.map(cell).join('')+'</tr>').join('')+'</tbody></table>';
}
const list=(items,empty)=>items.length?'<ul>'+items.map(t=>'<li>'+escape(t)+'</li>').join('')+'</ul>':'<p>'+escape(empty)+'</p>';
const block=(id,title,body)=>'<section id="'+id+'"><h2>'+title+'</h2>'+body+'</section>';
const labels={THIN:'Thin-wall',LAME:'Lamé',LINEAR_GAMMA:'Linear gamma',LOG_GAMMA:'Log gamma',CYLINDER:'Cylinder',SPHERE:'Sphere',ELLIPSOIDAL_HEAD:'Ellipsoidal head'};
const thrust={included:'Included in entered loads',excluded:'Excluded from entered loads; not added by the modeller', 'not-applicable':'Marked not applicable'};
const inputValue=value=>Number.isFinite(value)?String(value):'Not specified';
function caseBasis(plan){
  const i=plan.input;
  if(!i)return [];
  const forces=['P','Vc','Vl'].map(k=>k+' '+inputValue(i.loads?.[k])).join(', ');
  const moments=['Mc','Ml','Mt'].map(k=>k+' '+inputValue(i.loads?.[k])).join(', ');
  return [['Shell / attachment',[labels[i.shellType]??i.shellType,i.attachmentType].filter(Boolean).join(' / ')],
    ['Design pressure (MPa)',inputValue(i.designPressure)],['Pressure thrust',thrust[plan.thrustBasis]??'Not specified'],
    ['Signed forces ('+(i.forceUnit??'unit not specified')+')',forces],['Signed moments ('+(i.momentUnit??'unit not specified')+')',moments],
    ['Pressure stress / interpolation',[labels[i.pressureStressMethod]??i.pressureStressMethod,labels[i.coordinate]??i.coordinate].filter(Boolean).join(' / ')],
    ['Corrosion allowance (mm)',inputValue(i.corrosionAllowance)],
    ['Stress concentration factors','Kn '+inputValue(i.Kn)+', Kb '+inputValue(i.Kb)],
    ['Screening basis','S '+inputValue(i.allowableS)+', SPS '+inputValue(i.allowableSps)+' MPa; bending class '+(i.bendingClass??'Not specified')]];
}

export function reportWrcRows(model,store,failedGeometry=new Set()){
  const screens=model.features.filter(f=>f.op==='wrc-screen');
  return screens.map(({id,params,inputs:[load]})=>{
    const p=store.source===model?store.plans?.get(id):null;
    const name=p?.caseName||params?.caseName;
    const identity={id:name?name+' ('+id+')':id,load,attachment:p?.attachment,host:p?.hostId};
    if(store.source!==model)return {...identity,state:'Unavailable',note:'No WRC data for this model revision.'};
    if(!p||p.state!=='ready'||p.load!==load||p.id!==id)return {...identity,state:'Unavailable',note:p?.state!=='ready'&&p?.reason?p.reason:'No matching current WRC case.'};
    const base={...identity,basis:caseBasis(p)},stale=store.stale?.get(id);
    if(stale!==undefined)return {...base,state:'Out of date',calculatedRevision:stale,note:'Previous result belongs to revision '+stale+'. Recalculate in WRC.'};
    const bad=[...new Set([...failedUpstream(model.features,id,failedGeometry),...failedUpstream(model.features,p.padId,failedGeometry)])];
    if(bad.length)return {...base,state:'Geometry needs review',note:'No stress values included. Native geometry failed: '+bad.join(', ')+'.'};
    const entry=store.entries.get(id),result=entry?.result;
    if(!entry)return {...base,state:'Not returned',note:'Return the calculated case from WRC 537 to include results.'};
    if(entry.plan!==p||!result?.ok||!Number.isFinite(result.governing?.stressIntensity)||!Array.isArray(result.locations))
      return {...base,state:'Unavailable',note:'No valid result matching the current case.'};
    const g=result.governing;
    return {...base,state:'Calculated',location:[g.location,g.label].filter(Boolean).join(' / '),stress:g.stressIntensity,tier:result.tier,calculatedRevision:entry.calculatedRevision,
      note:[Number.isInteger(entry.calculatedRevision)&&entry.calculatedRevision!==model.revision?'Calculated at revision '+entry.calculatedRevision+'; case inputs and geometry unchanged.':'',p.warning,...(result.warnings??[])].filter(Boolean).join(' '),
      points:result.locations.flatMap(l=>Array.isArray(l.result?.rows)?l.result.rows.map(r=>[l.label??l.id,r.location,num(r.circumferential??r.radial),num(r.longitudinal??r.tangential),num(r.shear),num(r.stressIntensity)]):[])};
  });
}

function review(rows){
  if(!rows.length)return '<p>No WRC cases are defined.</p>';
  const current=new Set(rows.filter(r=>r.state==='Calculated'&&Number.isFinite(r.stress)));
  const groups=new Map();
  for(const r of rows){
    if(!r.attachment)continue;
    const group=groups.get(r.attachment)??[];
    group.push(r);groups.set(r.attachment,group);
  }
  const overview=Array.from(groups,([id,group])=>{
    const eligible=group.filter(r=>current.has(r));
    const peak=eligible.reduce((best,r)=>!best||r.stress>best.stress?r:best,null);
    return [id,eligible.length+' of '+group.length,peak?.id??'None returned',peak?.location??'-',num(peak?.stress)];
  });
  return '<p class="review-lead">'+current.size+' of '+rows.length+' cases have current results. '+
    'Empirical point stresses only; not a full stress field or code acceptance.</p>'+
    (overview.length?table(['Attachment','Current cases','Highest current case','Point / location','Stress intensity (MPa)'],overview):'')+
    (rows.length>current.size?list(rows.filter(r=>!current.has(r)).map(r=>r.id+': '+r.state+'. '+r.note),''):'');
}
function reviewBasis(rows){
  return rows.filter(r=>r.basis?.length).map(r=>'<h3>'+escape(r.id)+'</h3>'+table(['Input','Recorded value'],[
    ['Host / attachment',[r.host,r.attachment].filter(Boolean).join(' / ')||'Not identified'],
    ['Result revision',Number.isInteger(r.calculatedRevision)?(r.state==='Calculated'?'Calculated at revision ':'Prior result from revision ')+r.calculatedRevision:'Not recorded'],
    ...r.basis])).join('')||'<p>No resolved WRC inputs are available.</p>';
}

const css=`
@page{size:A4;margin:15mm}
*{box-sizing:border-box}html{color-scheme:light}body{color:#132236;background:#edf2f6;margin:0;font:11pt/1.4 system-ui,sans-serif}
main{background:#fff;max-width:210mm;padding:16mm;margin:18px auto;overflow-wrap:anywhere}
header{border-bottom:2px solid #28606d;padding-bottom:10px;margin-bottom:16px}
.kicker{font-size:9pt;color:#315762;letter-spacing:.08em;text-transform:uppercase}
h1{font-size:24pt;line-height:1.12;margin:6px 0 10px}h2{font-size:15pt;margin:20px 0 8px}h3{font-size:11pt;margin:14px 0 5px}
h2,h3{break-after:avoid-page}p{margin:4px 0 8px}small{display:block;font-size:8.5pt;color:#425970}
figure{margin:8px 0;break-inside:avoid;max-width:100%}figcaption{font-size:9pt;color:#425970}figure img{display:block;max-width:100%;max-height:105mm;object-fit:contain;border:1px solid #d3dfe8}
.drawing{display:grid;grid-template-columns:3fr 2fr;gap:3mm;align-items:start;margin:8px 0}.drawing img{width:100%;height:auto;max-height:62mm;object-fit:contain}
table{width:100%;border-collapse:collapse;font-size:9pt;margin:7px 0 10px}thead{display:table-header-group}
tr{break-inside:avoid}th,td{border-bottom:1px solid #bac9d4;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eef5f8;color:#213c4f}
.review-lead{padding:8px 10px;background:#eef5f8;border-left:3px solid #28606d;font-weight:600}
ul{margin:5px 0;padding-inline-start:22px}li{margin-bottom:4px}
@media print{body,main{background:white}main{padding:0;margin:0;max-width:none}th{print-color-adjust:exact}}
@media screen and (max-width:650px){main{margin:0;padding:15px}.drawing{grid-template-columns:1fr}}
`;

/** Standalone, offline report. SVG is used only in inert image context, not inserted as document markup. */
export function modelReportHtml({title,revision,date,signature,imageDataUrl,imageNote,drawingSvg,parameterRows=[],wrcRows=[],readiness=[],assignments=[],supports=[],pressures=[],limitations=[]}){
  const image=typeof imageDataUrl==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(imageDataUrl)?
    '<figure><img alt="Current 3D viewport" src="'+escape(imageDataUrl)+'"><figcaption>Current 3D view, without screen labels. Refer to the WRC table for exact point values.</figcaption></figure>':
    '<p>'+escape(imageNote??'No 3D image was available for this report.')+'</p>';
  const drawing=drawingSvg?.side&&drawingSvg?.end?
    '<p>'+escape(drawingSvg.label)+'</p><div class="drawing">'+[[drawingSvg.side,'Side view'],[drawingSvg.end,'End section']].map(([svg,alt])=>
      '<img alt="'+alt+'" src="data:image/svg+xml,'+escape(encodeURIComponent(svg))+'">').join('')+'</div>':
    '<p>No supported straight-pipe drawing for this model view.</p>';
  const results=wrcRows.length?
    table(['WRC case','Load','State','Governing point / location','Stress intensity (MPa)','Tier'],wrcRows.map(r=>[r.id,r.load,r.state,r.location??'—',num(r.stress),r.tier??'—']))+
    wrcRows.map(r=>(r.note||r.points?.length?'<h3>'+escape(r.id)+'</h3>':'')+(r.note?'<p>'+escape(r.note)+'</p>':'')+
    (r.points?.length?table(['Location','Point','Circ./radial (MPa)','Long./tangential (MPa)','Shear (MPa)','Stress intensity (MPa)'],r.points):'')).join(''):
    '<p>No WRC cases are defined.</p>';
  const material=assignments.length?table(['Assignment','Target','Material','Assigned wall (mm)','Source / temperature basis'],assignments.map(a=>[
    a.id,a.target,a.material,a.thicknessMm,a.properties?.source??'No referenced properties'])):'<p>No material assignments recorded.</p>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+escape(title)+'</title><style>'+css+
    '</style></head><body><main><header><p class="kicker">Local stress modeller · Revision record</p><h1>'+escape(title)+'</h1><p>Model revision '+escape(revision)+' · '+escape(date)+' (UTC)</p>'+
    (signature?'<small>Model SHA-256: '+escape(signature)+'</small>':'')+'</header>'+
    block('review','WRC review summary',review(wrcRows))+
    block('view','3D view',image)+block('drawing','Engineering drawing',drawing)+
    block('parameters','Model parameters',parameterRows.length?table(['Feature','Operation','Parameter','Value'],parameterRows.map(p=>[p.id,p.operation,p.label,p.value])):'<p>No explicit parameters recorded.</p>')+
    block('wrc','WRC 537 results','<p>Returned empirical results only. Stresses in MPa, rounded to three decimals for display.</p>'+results)+
    block('wrc-basis','WRC case input basis','<p>Current modeller inputs transferred to WRC in the indicated units. An out-of-date case shows the current inputs, not the basis of its prior result.</p>'+reviewBasis(wrcRows))+
    block('engineering','Materials, supports and pressure',material+'<h3>Support intent</h3>'+list(supports,'No support intent recorded.')+'<h3>Pressure intent</h3>'+list(pressures,'No pressure intent recorded.'))+
    block('mesh','Mesh readiness',list(readiness,'No mesh checklist available.'))+block('limitations','Limitations',list(limitations,'No additional notes.'))+'</main></body></html>';
}
