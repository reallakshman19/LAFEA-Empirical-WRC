export function inspectBoreVolumes(m,tol){
 if(!Number.isFinite(tol)||tol<=0||!Object.values(m).every(v=>Number.isFinite(v)&&v>=0)||m.probeVolume<=0)throw Error('Invalid native volume evidence');
 const issues=[];
 if(m.removed<=tol)issues.push('No measurable host material removed');
 if(Math.abs(m.nativeVolume-m.openedVolume-m.removed)>tol)issues.push('Opened-host volume differs from bore removal');
 if(m.residual>tol)issues.push('Host material remains in bore tool');
 if(Math.abs(m.startInside-m.probeVolume)>tol)issues.push('Bore start probe is not wholly in native cavity');
 if(m.endInsideOuter>tol)issues.push('Bore end probe is not wholly outside envelope');
 if(m.tubeOverlap>tol)issues.push('Bore tool intersects attachment material');
 return {state:issues.length?'warning':'measured',issues};
}

export function inspectPadVolumes(m,tol){
 if(!Number.isFinite(tol)||tol<=0||!Object.values(m).every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid native volume evidence');
 const issues=[];
 if(m.hostOverlap>tol)issues.push('Pad intersects host wall material');
 if(m.attachmentOverlap>tol)issues.push('Pad intersects attachment material');
 if(m.contactArea<=0)issues.push('No measurable outer-host contact face');
 return {state:issues.length?'warning':'measured',issues};
}

export function sameBoreAxis(a,b,tolerance){
 const dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
 return Math.abs(a.radius-b.radius)<=tolerance&&dist(a.start,b.start)<=tolerance&&dist(a.end,b.end)<=tolerance;
}

/** Relative OCCT integration target derived from user absolute volume tolerance.
 * Reserve one eighth of the tolerance per measurement; never enter nonadaptive regime. */
export function volumeIntegrationBudget(scale,tolerance){
 if(!Number.isFinite(scale)||scale<0||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Invalid volume integration budget');
 return Math.min(1e-3,tolerance/(8*Math.max(scale,tolerance)));
}
