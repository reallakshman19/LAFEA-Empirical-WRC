/** Sizing is a configurable geometric heuristic, not an accuracy certificate. */
export function meshSizeSuggestion(snapshot,regionId,elementsThroughWall,farMultiple,influenceMultiple){
  if(![elementsThroughWall,farMultiple,influenceMultiple].every(x=>Number.isFinite(x)&&x>0)||!Number.isInteger(elementsThroughWall)||farMultiple<=1)throw Error('Enter positive integral wall elements, far-field multiple > 1, and influence multiple');
  const region=snapshot.regionOwnership.find(r=>r.id===regionId);
  if(!region||region.state!=='mapped')throw Error('Select a current mapped native region');
  const g=snapshot.geometry.find(g=>g.id===region.root)?.definition;
  if(!g)throw Error('Native shell definition unavailable');
  let t;
  if(g.kind==='annular-sweep')t=g.section.outer-g.section.inner;
  else if(g.kind==='sphere-shell')t=g.outer-g.inner;
  else if(g.kind==='extended-shell')t=g.thickness;
  if(!Number.isFinite(t)||t<=0)throw Error('Native wall thickness is unavailable; enter mesh size explicitly');
  const localSize=t/elementsThroughWall;
  return {wallThickness:t,localSize,baseSize:localSize*farMultiple,distance:t*influenceMultiple};
}
export function mountMeshSizeAdvisory(root,getSnapshot,getDocument){
  const host=root.querySelector('#mesh-preparation'),status=root.querySelector('#prepare-status'),details=document.createElement('details'),summary=document.createElement('summary'),fields=[];
  summary.textContent='Suggest mesh sizes from native wall';details.append(summary);
  for(const label of ['Elements through wall','Far-field/local size ratio','Influence distance / wall thickness']){const row=document.createElement('label'),input=document.createElement('input');row.textContent=label;input.type='number';input.step='any';row.append(input);details.append(row);fields.push(input);}
  const button=document.createElement('button');button.type='button';button.textContent='Apply suggested sizes';details.append(button);host.querySelector('#prepare-geometry').before(details);
  button.onclick=()=>{try{const r=meshSizeSuggestion(getSnapshot(getDocument()),root.querySelector('#prepare-local-region').value,...fields.map(f=>f.value.trim()?Number(f.value):NaN));for(const [id,value] of [['prepare-size',r.baseSize],['prepare-local-size',r.localSize],['prepare-local-distance',r.distance]]){const input=root.querySelector('#'+id);input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));}status.textContent='Wall '+r.wallThickness+' mm; local '+r.localSize+' mm, base '+r.baseSize+' mm. Editable heuristic; verify convergence.';status.dataset.state='idle';}catch(error){status.textContent=error.message;status.dataset.state='warning';}};
}
