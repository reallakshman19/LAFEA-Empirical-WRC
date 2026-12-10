import { makeCylinder, makeSphere, drawCircle, measureShapeVolumeProperties, setOC } from 'replicad';
import initOC from 'replicad-opencascadejs/src/replicad_single.js';
import wasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import { compareVolume } from './kernel-protocol.js';
import {constructRecipe} from './solid-kernel.js';
import {shapeCacheKey,booleanVolumeBounds} from './solid-operations.js';

let ready;
async function initialize() {
  ready ??= initOC({locateFile:()=>wasmUrl}).then(oc=>{setOC(oc);return oc;}).catch(error=>{ready=null;throw error;});
  return ready;
}

// Exact BRep construction in the analytic source coordinate system.
function makeWall(value) {
  const make = radius => {
    if (value.kind==='sphere-shell') return makeSphere(radius);
    const path=value.path;
    if (path.kind==='line-path') return makeCylinder(radius,path.length,[0,0,0],[0,0,1]);
    return drawCircle(radius).translate(path.radius,0).sketchOnPlane('XZ')
      .revolve([0,0,1],{origin:[0,0,0],angle:path.angle});
  };
  const outerRadius=value.kind==='sphere-shell'?value.outer:value.section.outer;
  const innerRadius=value.kind==='sphere-shell'?value.inner:value.section.inner;
  let outer,inner;
  try {
    outer=make(outerRadius);
    inner=make(innerRadius);
    return outer.cut(inner);
  } finally {
    outer?.delete();
    inner?.delete();
  }
}
function measure(shape) {
  const props=measureShapeVolumeProperties(shape);
  try { return {volume:props.volume,centroid:props.centerOfMass}; } finally { props.delete(); }
}
/** One worker owns BRep wrappers. Physical geometry is cached separately from tessellation. */
export function createKernelSession() {
  const cache=new Map();
  let generation=0;
  return {
    async evaluate({solids,tolerance,angularTolerance,volumeTolerance}) {
      if (![tolerance,angularTolerance,volumeTolerance].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Invalid kernel settings');
      await initialize();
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
              entry={key,shape,volume,centroid,generation:++generation,mesh:null,meshKey:null};
              cache.set(id,entry);constructed++;
            } catch(error) {shape.delete();throw error;}
          } else reused++;
          const meshKey=JSON.stringify([tolerance,angularTolerance]);
          if (entry.meshKey!==meshKey) {
            const mesh=entry.shape.mesh({tolerance,angularTolerance});
            if (!mesh.vertices.length || !mesh.triangles.length) throw new Error('Kernel returned empty tessellation');
            entry.mesh={vertices:Float32Array.from(mesh.vertices),normals:Float32Array.from(mesh.normals),triangles:Uint32Array.from(mesh.triangles)};
            entry.meshKey=meshKey;
          }
          let comparison={};
          const reference=value.volume??(['translate','rotate'].includes(value.op)?dependencies[0].volume:undefined);
          if(reference!==undefined){
            comparison=compareVolume(entry.volume,reference,volumeTolerance);
            if(!comparison.withinTolerance)diagnostics.push([id,'Kernel and reference volumes differ by '+(comparison.relativeError*100).toPrecision(5)+'%']);
          }else if(['union','subtract','intersect','trim'].includes(value.op)){
            const [low,high]=booleanVolumeBounds(value.op,dependencies.map(dep=>dep.volume));
            const slack=Math.max(high,...dependencies.map(dep=>dep.volume))*volumeTolerance;
            if(entry.volume<low-slack||entry.volume>high+slack)diagnostics.push([id,'Boolean volume outside operand bounds']);
          }
          current.set(id,entry);
          results.push([id,{kind:'brep',key:entry.generation+':'+entry.meshKey,volume:entry.volume,centroid:entry.centroid,reference,...comparison,mesh:entry.mesh}]);
        } catch(error) {
          const failed=cache.get(id);
          if(failed){failed.shape.delete();cache.delete(id);}
          diagnostics.push([id,String(error?.message??error)]);
        }
      }
      return {results,diagnostics,constructed,reused};
    },
    dispose() { for(const entry of cache.values()) entry.shape.delete();cache.clear(); }
  };
}
