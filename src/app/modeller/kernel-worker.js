import { createKernelSession } from './brep-kernel.js';
const session=createKernelSession();
self.onmessage=async ({data})=>{
  const {id,payload}=data;
  try {
    const result=await session.evaluate(payload);
    self.postMessage({id,result});
  } catch(error) { self.postMessage({id,error:String(error?.message??error)}); }
};
