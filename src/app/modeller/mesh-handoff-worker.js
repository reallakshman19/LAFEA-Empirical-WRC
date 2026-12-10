import {reviewMeshHandoff} from './mesh-handoff.js';
self.onmessage=({data})=>{
  try{self.postMessage({result:reviewMeshHandoff(data.bundle,data.current,data.tolerances)});}
  catch(error){self.postMessage({error:String(error?.message??error)});}
};
