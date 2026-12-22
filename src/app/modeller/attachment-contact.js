/**
 * Does the flat base of an attachment meet its host all round? Pure geometry on the entered sizes: no DOM, no kernel, no
 * engineering factor. A line is followed down from each point of the base outline to the host's outer surface, so the
 * result is exact for the entered sizes to the search tolerance below, at 72 points round a circle (8 per straight side).
 */
import {surfaceFrame} from './surface-frame.js';
import {baseOutline} from './base-outline.js';
import {place} from './display-frames.js';

/** Lengths closer than this (mm) count as equal: the coordinate noise of a bisection, not an engineering allowance. */
export const CONTACT_TOLERANCE_MM=1e-6;
const SEATING_STEP_MM=0.1; // the offset the message suggests is rounded to this, always towards the host

/** Largest outside size of the host, used only to end the search. */
function hostSize(host){
  if(host.kind==='sphere-shell')return host.outer;
  if(host.kind==='annular-sweep')return host.section.outer;
  return Math.max(host.r0??0,host.r1??0,host.R??0,host.H??0,host.C??0);
}
/** Is a point (host coordinates) inside the solid envelope the attachment is trimmed to? */
export function insideHost(host,[x,y,z]){
  if(host.kind==='sphere-shell')return Math.hypot(x,y,z)<=host.outer;
  if(host.kind==='annular-sweep'){
    if(host.path.kind==='line-path')return z>=0&&z<=host.path.length&&Math.hypot(x,y)<=host.section.outer;
    const angle=((Math.atan2(y,x)*180/Math.PI)%360+360)%360;
    return angle<=host.path.angle&&Math.hypot(Math.hypot(x,y)-host.path.radius,z)<=host.section.outer;
  }
  const r=Math.hypot(x,y);
  if(z<0)return false;
  if(host.family==='cone')return z<=host.length&&r<=host.r0+(host.r1-host.r0)*z/host.length;
  if(host.family==='ellipsoid')return Math.hypot(r/host.R,z/host.H)<=1;
  if(host.family==='torisphere')return Math.atan2(z+host.d,r)>=host.a?Math.hypot(r,z+host.d)<=host.C:Math.hypot(Math.max(0,r-host.c),z)<=host.K;
  return false;
}
/** Height along the attachment axis, from its base, at which this outline point meets the host; null when it never does. */
function meetingHeight(host,frame,[x,y],height,reach){
  const at=t=>insideHost(host,place(frame,[x,y,t]));
  const top=Math.min(height,reach),step=hostSize(host)/64;
  if(at(top))return top;
  for(let t=top;t>-reach;t-=step)if(at(t-step)){
    let outside=t,inside=t-step;
    for(let i=0;i<60&&outside-inside>1e-10;i++){const mid=(outside+inside)/2;if(at(mid))inside=mid;else outside=mid;}
    return (outside+inside)/2;
  }
  return null;
}
function measure(host,params,outline){
  const frame=surfaceFrame(host,params),reach=2*hostSize(host)+Math.abs(params.offset);
  const heights=ring=>ring.map(p=>meetingHeight(host,frame,p,outline.height,reach));
  const outer=heights(outline.outer),rest=outline.inner?heights(outline.inner):heights([centre(outline.outer)]);
  const all=[...outer,...rest],met=all.filter(h=>h!==null).map(h=>-h);
  return {frame,outer,missed:all.length-met.length,most:met.length?Math.max(...met):Infinity,least:met.length?Math.min(...met):Infinity};
}
const centre=ring=>[0,1].map(i=>ring.reduce((s,p)=>s+p[i],0)/ring.length);

/** The normal offset at which the whole base meets the host, rounded towards it; null when no offset does that. */
function seatingOffset(host,params,outline,first){
  if(first.missed)return null;
  const seated=offset=>{const m=measure(host,{...params,offset},outline);return m.missed===0&&m.most<=CONTACT_TOLERANCE_MM;};
  for(const factor of [1,2,4]){
    const offset=Math.floor((params.offset-first.most*factor)/SEATING_STEP_MM+1e-6)*SEATING_STEP_MM;
    if(seated(offset))return Number(offset.toFixed(1));
  }
  return null;
}
/**
 * state: 'full' the base meets the host all round · 'partial' part of it is off the surface · 'line' it only touches ·
 * 'clear' no contact · 'off-host' part of it has no host under it · 'unknown' the base is not a flat outline of its own.
 * Gaps are in mm along the attachment axis. `trace` is the outline on the host surface, `base` the outline of the base.
 */
export function attachmentContact(host,params,source){
  const outline=baseOutline(source);
  if(!host||!outline)return {state:'unknown'};
  const m=measure(host,params,outline);
  const trace=outline.outer.map(([x,y],i)=>m.outer[i]===null?null:place(m.frame,[x,y,m.outer[i]]));
  const base=outline.outer.map(([x,y])=>place(m.frame,[x,y,0]));
  const state=m.least>CONTACT_TOLERANCE_MM?'clear':m.missed?'off-host':m.most<=CONTACT_TOLERANCE_MM?'full':m.least>=-CONTACT_TOLERANCE_MM?'line':'partial';
  return {state,gapMost:m.most,gapLeast:m.least,seating:state==='full'?null:seatingOffset(host,params,outline,m),trace,base};
}
/** Contact of every attachment placed on, and trimmed to, the same host: Map of trim id → {placement, host, ...contact}. */
export function attachmentContacts(document,values){
  const byId=new Map(document.features.map(f=>[f.id,f])),out=new Map();
  for(const trim of document.features){
    const placement=byId.get(trim.inputs[0]),host=trim.inputs[1];
    if(trim.op!=='trim-exterior'||placement?.op!=='place-on-surface'||placement.inputs[1]!==host||!values.has(trim.id))continue;
    out.set(trim.id,{placement:placement.id,host:values.get(host),...attachmentContact(values.get(host),placement.params,values.get(placement.inputs[0]))});
  }
  return out;
}
function hostWord(host){
  if(host?.kind==='sphere-shell')return 'sphere';
  if(host?.kind==='annular-sweep')return host.path.kind==='line-path'?'pipe':'elbow';
  return host?.family==='cone'?'cone':'head';
}
const mm=v=>(v<0.1?v.toPrecision(2):v.toFixed(1))+' mm';
/** The warning for one attachment; '' when its base meets the host all round, or when that cannot be told. */
export function contactWarning(id,contact){
  if(!contact||['full','unknown'].includes(contact.state))return '';
  const host=hostWord(contact.host);
  const fix=contact.seating===null?' Move it, or make it smaller.':' Set "Normal offset" of '+contact.placement+' to '+contact.seating.toFixed(1)+' mm or lower.';
  if(contact.state==='clear')return id+' does not touch the '+host+(Number.isFinite(contact.gapLeast)?': its base is '+mm(contact.gapLeast)+' clear of it.':'.')+fix;
  if(contact.state==='off-host')return 'Part of the base of '+id+' has no '+host+' under it (past the end, or wider than the '+host+').'+fix;
  if(contact.state==='line')return id+' only touches the '+host+' along a line or at a point: the gap grows to '+mm(contact.gapMost)+' at the edge of its base.'+fix;
  return 'Part of the base of '+id+' is off the '+host+': a gap of up to '+mm(contact.gapMost)+'.'+fix;
}
