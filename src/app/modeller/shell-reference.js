import {nativeMidwall} from './native-midwall.js';
/** Explicit native root and signed normal-offset model. */
export function shellReference(entry){
 const root=entry?.lineage?.host;
 if(!root||!entry.lineage.root)return {reason:'No persistent native host lineage'};
 const original=nativeMidwall(root),common={root:entry.lineage.root,source:root,transform:entry.lineage.transform??null,clipToMaterial:entry.value!==root};
 if(original.reference)return {...original,...common,offsetModel:'constant-normal'};
 if(root.kind==='extended-shell'&&root.family==='ellipsoid')return {...common,reference:{...root,R:(root.R+root.r)/2,H:(root.H+root.h)/2},offsetModel:'ellipsoid-normal-intersections',thicknessMm:null};
 return {reason:original.reason};
}
export function ellipsoidNormalOffsets(source,point){
 const R=(source.R+source.r)/2,H=(source.H+source.h)/2;
 const gradient=[point[0]/R**2,point[1]/R**2,point[2]/H**2],norm=Math.hypot(...gradient);
 if(!(norm>0))throw Error('Reference normal unavailable');
 const director=gradient.map(v=>v/norm);
 const intersect=(r,h)=>{
  const inv=[1/r**2,1/r**2,1/h**2],A=director.reduce((n,v,i)=>n+v*v*inv[i],0),B=2*director.reduce((n,v,i)=>n+v*point[i]*inv[i],0),C=point.reduce((n,v,i)=>n+v*v*inv[i],0)-1;
  const D=B*B-4*A*C;
  if(!(D>=0)||!(B>0))throw Error('No unique near normal intersection');
  return 2*C/(-B-Math.sqrt(D));
 };
 const outerOffsetMm=intersect(source.R,source.H),innerOffsetMm=intersect(source.r,source.h);
 if(!(outerOffsetMm>0&&innerOffsetMm<0))throw Error('Reference not bracketed by native walls');
 return {director,outerOffsetMm,innerOffsetMm,thicknessMm:outerOffsetMm-innerOffsetMm};
}
