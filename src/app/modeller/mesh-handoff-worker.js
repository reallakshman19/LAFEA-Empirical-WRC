import {meshTriangleQuality} from './mesh-triangle-quality.js';
import {returnedMeshes} from './mesh-return-format.js';
import {isShellReturn} from './mesh-return-format.js';
import {reviewNativeShellHandoff} from './native-shell-handoff.js';
import {reviewMeshHandoff} from './mesh-handoff.js';
self.onmessage=({data})=>{
  try{const result=(isShellReturn(data.bundle)?reviewNativeShellHandoff:reviewMeshHandoff)(data.bundle,data.current,data.tolerances);
    const quality=returnedMeshes(data.bundle).map(mesh=>Float32Array.from(meshTriangleQuality(mesh),v=>v??NaN));
    self.postMessage({result,quality},quality.map(v=>v.buffer));}
  catch(error){self.postMessage({error:String(error?.message??error)});}
};
