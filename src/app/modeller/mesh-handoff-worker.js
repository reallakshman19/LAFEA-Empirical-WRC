import {isShellReturn} from './mesh-return-format.js';
import {reviewNativeShellHandoff} from './native-shell-handoff.js';
import {reviewMeshHandoff} from './mesh-handoff.js';
self.onmessage=({data})=>{
  try{self.postMessage({result:(isShellReturn(data.bundle)?reviewNativeShellHandoff:reviewMeshHandoff)(data.bundle,data.current,data.tolerances)});}
  catch(error){self.postMessage({error:String(error?.message??error)});}
};
