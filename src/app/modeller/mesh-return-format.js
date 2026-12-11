export const isShellReturn=bundle=>bundle?.schema==='local-stress-shell-mesh-handoff/1';
export function returnedMeshes(bundle){
 if(isShellReturn(bundle))return [{bodyId:bundle.bodyId,nodes:bundle.nodes,boundaryTriangles:bundle.triangles,triangles:bundle.triangles,regions:[],idealization:'shell'}];
 return bundle?.meshes??[];
}
