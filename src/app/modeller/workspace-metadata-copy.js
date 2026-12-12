/** Mesh bundles are immutable by workspace convention; copy mutable metadata only.
 * This keeps unchanged meshes out of the JSON round-trip during remesh proposals. */
export function copyWorkspaceMetadata(workspace){
 const {bodies,...rest}=workspace;
 const metadata=JSON.parse(JSON.stringify({...rest,bodies:bodies.map(({bundle,...entry})=>entry)}));
 return {...metadata,bodies:metadata.bodies.map((entry,i)=>({...entry,bundle:bodies[i].bundle}))};
}
