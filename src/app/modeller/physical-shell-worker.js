import {solvePhysicalShellMechanical} from './physical-shell-solve.js';
self.onmessage=({data})=>{try{self.postMessage({ok:true,result:solvePhysicalShellMechanical(data.mesh)});}catch(error){self.postMessage({ok:false,error:String(error.message??error)});}};
