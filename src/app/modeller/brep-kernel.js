import {inspectClashes} from './clash-kernel.js';
import {inspectGeometry} from './health-kernel.js';
import {kernelErrorText} from './geometry-status.js';
import { measureShapeVolumeProperties, setOC } from 'replicad';
import {makeWall} from './host-geometry.js';
import {nativeLineage} from './engineering-regions.js';
import {planRegionReuse,finishRegionReuse} from './region-cache.js';
import {resolveKernelRegions,describePickFaces,describePickEdges} from './region-kernel.js';
import {nativeEdges} from './edge-picking.js';
import {buildNativeFaceGroups} from './face-picking.js';
import initOC from 'replicad-opencascadejs/src/replicad_single.js';
import wasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import { compareVolume } from './kernel-protocol.js';
import {constructRecipe} from './solid-kernel.js';
import {exportNativePreparation} from './native-step-preparation.js';
import {ellipsoidCrownTrimExchange} from './native-exchange-partition.js';
import {shapeCacheKey,booleanVolumeBounds} from './solid-operations.js';

let ready;
async function initialize() {
  ready ??= initOC({locateFile:()=>wasmUrl}).then(oc=>{setOC(oc);return oc;}).catch(error=>{ready=null;throw error;});
  return ready;
}

function measure(shape) {
  const props=measureShapeVolumeProperties(shape);
  try { return {volume:props.volume,centroid:props.centerOfMass}; } finally { props.delete(); }
}
/** One worker owns BRep wrappers. Physical geometry is cached separately from tessellation. */
export function createKernelSession() {
  const cache=new Map();
  // Generated at the BRep owner, not stamped later by the transport.
  const nativeSession=Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  let generation=0,regionCache=new Map();
  return {
    async evaluate({solids,regions=[],tolerance,angularTolerance,volumeTolerance,preparation,clashes,health}) {
      if (![tolerance,angularTolerance,volumeTolerance].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Invalid kernel settings');
      const oc=await initialize();
      const capacity=()=>{const n=(oc.HEAPU8??oc.HEAP8)?.buffer?.byteLength;return Number.isFinite(n)&&n>0?n:null;};
      let peakObservedWasmHeapCapacityBytes=capacity();
      const sampleCapacity=()=>{const n=capacity();if(n!==null)peakObservedWasmHeapCapacityBytes=Math.max(peakObservedWasmHeapCapacityBytes??0,n);};
      const wanted=new Set(solids.map(([id])=>id));
      for (const [id,entry] of cache) if (!wanted.has(id)) {entry.shape.delete();cache.delete(id);}
      const results=[],diagnostics=[],current=new Map();
      let constructed=0,reused=0;
      for (const [id,value,inputIds] of solids) {
        let entry=cache.get(id);
        try {
          const dependencies=(inputIds??[]).map(ref=>current.get(ref));
          if(dependencies.some(dep=>!dep))throw new Error('Current BRep operand unavailable');
          const key=shapeCacheKey(value,dependencies);
          if (entry?.key!==key) {
            if (entry) {entry.shape.delete();cache.delete(id);}
            const shape=value.kind==='solid-recipe'?constructRecipe(value,dependencies):makeWall(value);
            try {
              if (shape.isNull) throw new Error('Kernel returned null geometry');
              const {volume,centroid}=measure(shape);
              if (!Number.isFinite(volume)||volume<=0||!centroid.every(Number.isFinite)) throw new Error('No positive solid material or invalid mass properties');
              const exchangePartition=value.op==='trim-exterior'
                ?ellipsoidCrownTrimExchange(dependencies[0]?.value,current.get(dependencies[0]?.inputIds[0])?.value,dependencies[1]?.value):null;
              entry={key,shape,volume,centroid,value,exchangePartition,inputIds:inputIds??[],lineage:nativeLineage(id,value,dependencies),nativeSession,generation:++generation,mesh:null,meshKey:null};
              cache.set(id,entry);constructed++;
            } catch(error) {shape.delete();throw error;}
          } else reused++;
          const meshKey=JSON.stringify([tolerance,angularTolerance]);
          current.set(id,entry);
          // Physical CAD remains available when display tessellation fails.
          try{if (entry.meshKey!==meshKey) {
            const mesh=entry.shape.mesh({tolerance,angularTolerance});
            if (!mesh.vertices.length || !mesh.triangles.length) throw new Error('Kernel returned empty tessellation');
            let mapping;
            try{mapping=buildNativeFaceGroups(mesh,describePickFaces(entry.shape));}
            catch(error){mapping={groups:[],warning:'Native face inspection unavailable: '+String(error?.message??error)};}
            entry.mesh={vertices:Float32Array.from(mesh.vertices),normals:Float32Array.from(mesh.normals),triangles:Uint32Array.from(mesh.triangles),faceGroups:mapping.groups,faceWarning:mapping.warning};
            let edgeMap;
            try{edgeMap=nativeEdges(entry.shape.meshEdges({tolerance,angularTolerance}),describePickEdges(entry.shape));}
            catch(error){edgeMap={groups:[],lines:[],warning:'Native edge inspection unavailable: '+String(error?.message??error)};}
            Object.assign(entry.mesh,{edgeGroups:edgeMap.groups,edgeLines:Float32Array.from(edgeMap.lines),edgeWarning:edgeMap.warning});
            entry.meshKey=meshKey;
          }}catch(error){
            diagnostics.push([id,'Display tessellation unavailable; exact BRep retained: '+String(error?.message??error)]);
            entry.mesh={vertices:new Float32Array(),normals:new Float32Array(),triangles:new Uint32Array(),faceGroups:[],faceWarning:'Display tessellation unavailable; exact CAD remains exportable',edgeGroups:[],edgeLines:new Float32Array(),edgeWarning:'Display tessellation unavailable'};
            entry.meshKey=null;
          }
          let comparison={};
          const reference=value.volume??(['translate','rotate','place-in-frame','place-on-box-face','place-on-surface'].includes(value.op)?dependencies[0].volume:undefined);
          if(reference!==undefined){
            comparison=compareVolume(entry.volume,reference,volumeTolerance);
            if(!comparison.withinTolerance)diagnostics.push([id,'Kernel and reference volumes differ by '+(comparison.relativeError*100).toPrecision(5)+'%']);
          }else if(['union','subtract','intersect','trim'].includes(value.op)){
            const [low,high]=booleanVolumeBounds(value.op,dependencies.map(dep=>dep.volume));
            const slack=Math.max(high,...dependencies.map(dep=>dep.volume))*volumeTolerance;
            if(entry.volume<low-slack||entry.volume>high+slack)diagnostics.push([id,'Boolean volume outside operand bounds']);
          }
          if(value.op==='trim-exterior'&&entry.volume>dependencies[0].volume*(1+volumeTolerance))diagnostics.push([id,'Exterior trim increased attachment volume']);
          current.set(id,entry);
          results.push([id,{kind:'brep',nativeSession,generation:entry.generation,key:entry.generation+':'+entry.meshKey,volume:entry.volume,centroid:entry.centroid,reference,...comparison,mesh:entry.mesh}]);
        } catch(error) {
          const failed=cache.get(id);
          if(failed){failed.shape.delete();cache.delete(id);}
          diagnostics.push([id,kernelErrorText(error)]);
        }finally{sampleCapacity();}
      }
      const regionPlan=planRegionReuse(regions,current,regionCache);
      const resolved=finishRegionReuse(regions,regionPlan,resolveKernelRegions(regionPlan.pending,current));
      regionCache=resolved.cache;
      const nativePreparation=preparation?await exportNativePreparation(preparation,current,regions,resolved.ordered,tolerance,volumeTolerance):undefined;
      const geometryHealth=health?inspectGeometry(oc,health,current,diagnostics):undefined;
      sampleCapacity();
      return {results,diagnostics,constructed,reused,...(geometryHealth?{geometryHealth}:{}),...(clashes?{clashes:inspectClashes(clashes,current)}:{}),regions:resolved.ordered,...(nativePreparation?{preparation:nativePreparation}:{}),regionComputed:resolved.computed,regionReused:resolved.reused,memory:{wasmHeapCapacityBytes:capacity(),peakObservedWasmHeapCapacityBytes,cacheBodies:cache.size,cacheRegions:regionCache.size}};
    },
    dispose() { for(const entry of cache.values()) entry.shape.delete();cache.clear();regionCache.clear(); }
  };
}
