/**
 * Plain words for the modeller's own codes and reasons, as shown on the page. The codes stay in the data attributes, the
 * saved model and the exports, so nothing that reads them changes. Pure; no DOM.
 */
const REASONS=new Map(Object.entries({
  'No matching trimmed host-contact face':'No contact: no face of the attachment lies on the host.',
  'No valid contact patch or tolerance':'No contact: no face of the attachment lies on the host.',
  'Geometric footprint only; structural coupling not verified':'Measured on the built shape. The weld strength is not checked.',
  'Opened-host overlap requires independent verification':'Measured on the built shape, beside the bore. The weld strength is not checked.',
  'Closed topological contact boundary candidate; independent expected footprint and structural coupling not verified':'Measured on the built shape; there is no second calculation of it. The weld strength is not checked.',
  'Trim host and physical host do not share native root':'The attachment is trimmed to one host and welded to another.',
  'Transformed host interface not supported by native exterior trim':'The host was moved after the trim, so the contact cannot be measured.',
  'Native host unavailable':'The host shape is not available.',
  'External weld requires uncut native pressure wall':'An external weld needs a host wall without a cut.',
  'Penetrating weld requires explicit opened host':'A weld through the wall needs the host with its bore cut.',
  'Ambiguous host surface support':'The host face under the attachment is not clear. Try a smaller tolerance.',
  'Ambiguous surface support; reduce tolerance':'The surface is not clear. Try a smaller tolerance.',
  'No matching current BRep face':'No face of the built shape matches this surface.',
  'Target has no matching native host lineage':'This body is not made from that host.',
  'Native geometry measured; pressure and structural coupling not verified':'Measured on the built shape. Pressure and weld strength are not checked.',
  'Kernel unavailable':'The exact geometry is not available.',
  'Current native observation unavailable':'Waiting for the exact geometry.',
  'Nominal junction resultants only; weld coupling, pressure thrust and solver applicability not verified':'Moved to the junction on the host surface. Pressure thrust is not added.',
  'Weld requires direct placement on its actual native trim host':'The weld needs an attachment that is placed on, and trimmed to, the same host.',
  'Weld physical host does not match placement and attachment intent':'The weld names a different host from the one the attachment is placed on.',
  'Attachment placement and trim source do not match':'The attachment is placed on one host and trimmed to another.',
  'External attachment does not reference the uncut native host':'An external attachment should be welded to the host without a cut.',
  'External attachment has bore inspection on the same interface; review intent':'An external attachment has a bore check: is it meant to go through the wall?',
  'Penetration must reference a cut of the same native host':'An attachment through the wall should be welded to the same host with its bore cut.',
  'No matching native bore inspection for this opened host and attachment':'Bore not checked: add "Check bore clearance" to measure it.',
  'Matching bore inspection not fully measured':'The bore check is not complete.',
  'Current native contact footprint unavailable or unresolved':'The contact area is not measured.',
  'One or more matching pad inspections are unresolved or warn':'A pad check is not complete or has a warning.',
}));
/** The plain sentence for a known reason; any other text is shown as it is. */
export const plainReason=reason=>REASONS.get(reason)??reason;

const WALL={'uncut-native-source':'host wall not cut','bore-measured':'bore cut and measured',unresolved:'host wall not checked'};
export const wallText=code=>WALL[code]??code;
const STATE={footprint:'contact measured',candidate:'contact measured',resolved:'found',measured:'measured',unresolved:'not measured',warning:'has a warning',pending:'waiting for the exact geometry'};
export const stateText=code=>STATE[code]??code;
export const intentText=code=>code==='external'?'on the outside of the wall':code==='penetrating'?'through the wall':code;
const MEASURE={contactArea:'contact area',removedVolume:'volume removed'};
/** camelCase measurement names, spelt out. */
export const measureText=key=>MEASURE[key]??key.replace(/([A-Z])/gu,letter=>' '+letter.toLowerCase());

const number=(v,digits)=>v.toLocaleString('en-US',{maximumFractionDigits:digits});
/** One connection (interface-evidence.js) as sentences. */
export function connectionText(c){
  const checks=(name,list)=>list.length?[name+' '+list.map(x=>x.id+': '+stateText(x.state)).join(', ')]:[];
  return [c.id+': '+intentText(c.intent),wallText(c.hostWall),...(c.contact?.state==='unresolved'?[]:[stateText(c.contact?.state??'pending')]),...checks('bore check',c.bore),...checks('pad check',c.pads)].join(' · ')
    +'. The weld strength is not checked.'+c.warnings.map(w=>' '+plainReason(w)).join('');
}
/** One named surface, weld or check (region evidence from the worker). */
export function regionText(request,info){
  const reason=plainReason(info?.reason??'Current native observation unavailable');
  if(['bore-inspection','pad-inspection'].includes(request.kind)){
    const measured=Object.entries(info?.measurements??{}).map(([k,v])=>measureText(k)+' '+v.toPrecision(5)+(k==='contactArea'?' mm²':' mm³')).join(' · ');
    return request.id+': '+reason+(measured?' '+measured:'');
  }
  if(request.kind==='weld-interface'){
    const measured=Number.isFinite(info?.traceLength)?'contact area '+number(info.area,3)+' mm² · '+(info.traceKind==='boundary-total'?'length round the contact ':'weld line ')+number(info.traceLength,3)+' mm. ':'';
    return request.id+' ('+request.weldType+' weld '+request.size+' mm, '+intentText(request.intent)+'): '+measured+reason;
  }
  return request.id+' ('+request.role+' surface): '+(info?.state==='resolved'?info.faceCount+(info.faceCount===1?' face, ':' faces, ')+number(info.area,3)+' mm²':reason);
}
/** What the exact-geometry worker did, in sentences. */
export function kernelText({constructed,reused},diagnostics,stale){
  return ['Exact geometry: '+constructed+(constructed===1?' shape':' shapes')+' built, '+reused+' kept from before.',
    ...diagnostics.map(([id,message])=>id+': '+message),
    ...(stale.length?['Faded orange: the last good shape of '+stale.join(', ')+'; it was not rebuilt.']:[]),
    diagnostics.length?'Do not rely on the shapes named above.':'Volumes are measured on the built shapes. Weld strength is not checked here.'].join('\n');
}
