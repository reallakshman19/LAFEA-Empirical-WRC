import initOC from 'replicad-opencascadejs/src/replicad_single.js';
import wasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import {makeBox, setOC, Solid} from 'replicad';
import {inspectGeometry} from '../../src/app/modeller/health-kernel.js';

// Deliberately create a topological solid with a one-face, open shell.
export async function inspectOpenSolid() {
  const oc = await initOC({locateFile:()=>wasmUrl});
  setOC(oc);
  const box=makeBox([0,0,0],[10,10,10]), faces=box.faces;
  const builder=new oc.TopoDS_Builder(), shell=new oc.TopoDS_Shell(), native=new oc.TopoDS_Solid();
  try {
    builder.MakeShell(shell);
    builder.Add(shell,faces[0].wrapped);
    builder.MakeSolid(native);
    builder.Add(native,shell);
    const shape=new Solid(native);
    return inspectGeometry(oc,{id:1,bodyIds:['open-solid'],thresholds:{edgeMm:.5,faceMm2:.25}},
      new Map([['open-solid',{shape}]]),[]).results[0];
  } finally {
    native.delete();shell.delete();builder.delete();
    for(const face of faces)face.delete();
    box.delete();
  }
}
