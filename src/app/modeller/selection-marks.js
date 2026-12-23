/**
 * What the 3-D view draws for a selected feature that is not itself a finished body: sections, paths, tools, placements,
 * welds, loads and results. Display only. Pure; no DOM, no kernel. Marks, in model coordinates (mm):
 *   {type:'line', points, closed}   {type:'arrow', from, direction, length}
 *   {type:'body', id, value, frame, kept?}   {type:'faces', body, faceIds}
 */
import {isSolid} from './solid-operations.js';
import {isSurfaceHost,surfaceFrame} from './surface-frame.js';
import {localLoadPlan} from './local-loads.js';
import {IDENTITY,bodyPlaces,place,turn} from './display-frames.js';

const TURN=2*Math.PI;
const ring=(r,at)=>Array.from({length:72},(_,i)=>at(r*Math.cos(TURN*i/72),r*Math.sin(TURN*i/72)));
const line=(points,frame,closed=false)=>({type:'line',points:points.map(p=>place(frame,p)),closed});
/** The section sits at the start of the path: across Z for a straight one, in the XZ plane for a bend. */
function sectionMarks(section,path,frame){
  const at=path?.kind==='arc-path'?(u,v)=>[path.radius+u,0,v]:(u,v)=>[u,v,0];
  return [line(ring(section.outer,at),frame,true),line(ring(section.inner,at),frame,true)];
}
function pathMark(path,frame){
  const steps=path.kind==='arc-path'?48:1;
  return line(Array.from({length:steps+1},(_,i)=>{
    if(path.kind==='line-path')return [0,0,path.length*i];
    const a=path.angle*Math.PI/180*i/steps;return [path.radius*Math.cos(a),path.radius*Math.sin(a),0];
  }),frame);
}
/** Prefer the places where the body adds material; a bore tool has only the place where it cuts. */
export function shownPlaces(document,values,id){
  const places=bodyPlaces(document,values,id),adds=places.filter(p=>!p.tool);
  return adds.length?adds:places;
}
const hostRadius=host=>host?.section?.outer??host?.outer??host?.R??host?.r0??100;

export function selectionMarks(document,values,id,{visible=new Set(),regions=new Map(),contacts=new Map()}={}){
  const features=new Map(document.features.map(f=>[f.id,f]));
  const marksOf=(key,depth=0)=>{
    const feature=features.get(key),value=values.get(key);
    if(!feature||!value||depth>6)return [];
    const users=op=>document.features.filter(f=>f.op===op&&f.inputs.includes(key)&&values.has(f.id));
    const bodies=()=>visible.has(key)?[]:shownPlaces(document,values,key).map(p=>({type:'body',id:key,value,frame:p.frame}));
    if(value.kind==='annulus'){
      const sweeps=users('sweep-annulus');
      return sweeps.length?sweeps.flatMap(s=>shownPlaces(document,values,s.id).flatMap(p=>sectionMarks(value,values.get(s.id).path,p.frame))):sectionMarks(value,null,IDENTITY);
    }
    if(['line-path','arc-path'].includes(value.kind)){
      const sweeps=users('sweep-annulus');
      return sweeps.length?sweeps.flatMap(s=>shownPlaces(document,values,s.id).map(p=>pathMark(value,p.frame))):[pathMark(value,IDENTITY)];
    }
    if(value.op==='place-on-surface'){
      const host=values.get(feature.inputs[1]),out=bodies();
      if(!isSurfaceHost(host))return out;
      const local=surfaceFrame(host,feature.params),reach=hostRadius(host);
      for(const p of shownPlaces(document,values,key)){
        out.push({type:'arrow',from:place(p.frame,local.point),direction:turn(p.frame,local.normal),length:reach});
        out.push(line([local.point,local.point.map((v,i)=>v+local.tangent[i]*reach*0.4)],p.frame));
      }
      return out;
    }
    if(isSolid(value))return bodies();
    if(value.kind==='weld-interface')return weldMarks(key,feature);
    if(value.kind==='local-load')return [...marksOf(feature.inputs[0],depth+1),...loadMarks(key,feature)];
    if(['wrc-screen','legacy-fe','physical-shell'].includes(value.kind))return marksOf(feature.inputs[0],depth+1);
    if(['engineering-region','box-face-region'].includes(value.kind)){
      const faces=regions.get(key)?.nativeFaceIds;
      return faces?.length?[{type:'faces',body:feature.inputs[0],faceIds:faces}]:shownBody(feature.inputs[0]);
    }
    return feature.inputs.flatMap(input=>shownBody(input));
  };
  const shownBody=key=>isSolid(values.get(key))?shownPlaces(document,values,key).map(p=>({type:'body',id:key,value:values.get(key),frame:p.frame})):marksOf(key,1);
  function weldMarks(key,feature){
    const contact=contacts.get(feature.inputs[0]);
    if(!contact?.trace||contact.trace.some(p=>p===null))return shownBody(feature.inputs[0]);
    return shownPlaces(document,values,feature.inputs[0]).map(p=>line(contact.trace,p.frame,true));
  }
  function loadMarks(key){
    const load=localLoadPlan(document,values).find(l=>l.id===key);
    if(load?.state!=='mapped')return [];
    const {Fx,Fy,Fz,Mx,My,Mz}=load.global,trim=features.get(features.get(load.weld)?.inputs[0]),length=0.8*hostRadius(values.get(trim?.inputs[1]));
    const arrow=(v,scale)=>{const n=Math.hypot(...v);return n>0?[{type:'arrow',from:load.application,direction:v.map(x=>x/n),length:length*scale}]:[];};
    return [...arrow([Fx,Fy,Fz],1),...arrow([Mx,My,Mz],0.6).map(a=>({...a,double:true}))];
  }
  return marksOf(id);
}

/** One line under the view saying what the marks are; '' for a finished body, which is coloured itself. */
export function markText(kind,marks){
  if(!marks.length)return '';
  const text={
    annulus:'the section, at the start of its path','line-path':'the centreline','arc-path':'the centreline',
    'place-on-surface':'the body where it is placed; the arrow points out of the host','weld-interface':'the weld line on the host',
    'local-load':'the weld line, the force (single arrow) and the moment (double arrow), as reported on the pipe: the attachment gets the reverse','wrc-screen':'the junction this WRC 537 result is for, with its loads',
    'legacy-fe':'the junction this FE result is for, with its loads','physical-shell':'the junction this FE model is for, with its loads',
    'engineering-region':'the named surface','box-face-region':'the named face',
  }[kind];
  return text??'the shape this feature uses';
}
/** The key `markText` reads: a placement goes by its operation, everything else by what it evaluates to. */
export const markKind=value=>value?.op==='place-on-surface'?'place-on-surface':value?.kind;
