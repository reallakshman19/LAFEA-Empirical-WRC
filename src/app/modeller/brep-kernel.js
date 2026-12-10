import { makeCylinder, makeSphere, drawCircle, measureShapeVolumeProperties, setOC } from 'replicad';
import initOC from 'replicad-opencascadejs/src/replicad_single.js';
import wasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import { compareVolume } from './kernel-protocol.js';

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
  try { return props.volume; } finally { props.delete(); }
}
/** One worker owns BRep wrappers. Physical geometry is cached separately from tessellation. */
export function createKernelSession() {
  const cache=new Map();
  return {
    async evaluate({solids,tolerance,angularTolerance,volumeTolerance}) {
      if (![tolerance,angularTolerance,volumeTolerance].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Invalid kernel settings');
      await initialize();
      const wanted=new Set(solids.map(([id])=>id));
      for (const [id,entry] of cache) if (!wanted.has(id)) {entry.shape.delete();cache.delete(id);}
      const results=[],diagnostics=[];
      let constructed=0,reused=0;
      for (const [id,value] of solids) {
        let entry=cache.get(id);
        const key=JSON.stringify(value);
        try {
          if (entry?.key!==key) {
            if (entry) {entry.shape.delete();cache.delete(id);}
            const shape=makeWall(value);
            try {
              if (shape.isNull) throw new Error('Kernel returned null geometry');
              const volume=measure(shape);
              if (!Number.isFinite(volume)||volume<=0) throw new Error('Kernel returned nonpositive volume');
              entry={key,shape,volume,mesh:null,meshKey:null};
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
          const comparison=compareVolume(entry.volume,value.volume,volumeTolerance);
          if (!comparison.withinTolerance) diagnostics.push([id,'Kernel and analytic volumes differ by '+(comparison.relativeError*100).toPrecision(5)+'%']);
          results.push([id,{kind:'brep',key:entry.key+entry.meshKey,volume:entry.volume,reference:value.volume,...comparison,mesh:entry.mesh}]);
        } catch(error) { diagnostics.push([id,String(error?.message??error)]); }
      }
      return {results,diagnostics,constructed,reused};
    },
    dispose() { for(const entry of cache.values()) entry.shape.delete();cache.clear(); }
  };
}
