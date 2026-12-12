/** Geometry role suggestions remain separate from designer-assigned boundary conditions. */
export const boundaryRoles=['unassigned','remote-cut','free-end','weld','bore','other'];
export const boundaryConditions=['unassigned','free','fixed','translations','wrench'];
export function boundaryCandidates(loop,regionMatches){
 const matches=(regionMatches??[]).filter(x=>x.loopId===loop.id&&x.state==='corroborated');
 const roles=[...new Set(matches.map(x=>x.role))];
 const suggestion=roles.length===1&&['start','end'].includes(roles[0])?'remote-cut-or-free-end':roles.length===1&&roles[0]==='inner'?'bore-candidate':null;
 return {loopId:loop.id,suggestion,regionIds:matches.map(x=>x.id),state:matches.length===1?'candidate':matches.length?'ambiguous':'unassigned'};
}
export function translationAxes(axes){
 if(!Array.isArray(axes)||axes.length===0||new Set(axes).size!==axes.length||axes.some(a=>!['x','y','z'].includes(a)))throw Error('Select distinct restrained global translations; use free for none');
 return ['x','y','z'].filter(a=>axes.includes(a));
}
export function resolveBoundaryIntent(loops,assignments){
 if(!Array.isArray(loops)||!Array.isArray(assignments))throw Error('Missing boundary definitions');
 const ids=new Map(loops.map(l=>[l.id,l])),seen=new Set();
 const result=[];
 for(const a of assignments){
  const loop=ids.get(a.loopId);
  if(!loop||seen.has(a.loopId))throw Error('Foreign or duplicate boundary assignment');
  if(!boundaryRoles.includes(a.role)||!boundaryConditions.includes(a.condition))throw Error('Unknown boundary role or condition');
  if(a.condition==='wrench'&&!['free-end','remote-cut','other'].includes(a.role))throw Error('Wrench requires explicit free-end, remote-cut or other load boundary');
  if(a.condition==='translations'&&a.role==='weld')throw Error('Translation restraint is not a weld coupling');
  const translations=a.condition==='translations'?{fixedTranslations:translationAxes(a.fixedTranslations)}:{};
  seen.add(a.loopId);result.push({...a,...translations,nodeIds:[...loop.nodeIds]});
 }
 return [...result,...loops.filter(l=>!seen.has(l.id)).map(l=>({loopId:l.id,role:'unassigned',condition:'unassigned',nodeIds:[...l.nodeIds]}))];
}
