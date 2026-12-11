import {unrolledLayout,buildUnrolledHtml,toModel,positionOf} from '../wrc/vessel-unrolled.js';
import {snapMove,nextGridLine} from '../sketch/canvas-snap.js';
import {stressMapNote} from '../wrc/vessel-stressmap.js';
import {moveAssembly,spacingRows,mapFromScreens} from './vessel-layout-model.js';
/** One pointer gesture creates one feature transaction. Drag redraw is display only. */
export function mountModellerUnrolled(root,{getDoc,getScreens,select,apply,notice}){
  const slot=root.querySelector('#drawing-unrolled'),info=root.querySelector('#drawing-spacing'),snap=root.querySelector('#drawing-snap'),capture=root.querySelector('#drawing-snap-radius'),ca=root.querySelector('#drawing-spacing-ca'),showMap=root.querySelector('#drawing-map');
  let state=null,drag=null;slot.tabIndex=-1;
  function render(){
    if(!state||!state.links.length){slot.replaceChildren();info.textContent='';return;}
    const {doc,links,cases,active}=state,L=unrolledLayout(cases);
    const spacing=spacingRows(cases,links,ca.value===''?0:Number(ca.value)),flags=links.map((_,i)=>spacing.pairs.some(p=>p.close&&(p.a===i||p.b===i))?'close':null);
    const mapped=showMap.checked?mapFromScreens(doc,links,cases,getScreens(),L):null;
    slot.innerHTML=buildUnrolledHtml(cases,active,{layout:L,flags,map:mapped?.map,mapNote:mapped?.map?stressMapNote(mapped.map,L.u):'',id:'modeller-unrolled'});
    info.replaceChildren();
    const append=(str)=>{const p=document.createElement('p');p.textContent=str;info.append(p);};
    if(!spacing.rule)append('Spacing unavailable: check entered corrosion deduction and shell wall dimensions.');
    if(spacing.rule)append('App spacing advisory (not a WRC rule); '+(ca.value===''?'nominal wall, no corrosion deducted':'entered corrosion allowance '+ca.value+' mm')+'; limit '+spacing.rule.limit.toFixed(2)+' mm.');
    for(const p of spacing.pairs)if(p.close)append(links[p.a].trim.id+' / '+links[p.b].trim.id+': '+(p.overlap?'footprints touch or overlap':p.gap.toFixed(2)+' mm edge gap')+'.');
    if(spacing.rule&&spacing.pairs.length&&!spacing.pairs.some(p=>p.close))append('All '+spacing.pairs.length+' supported nominal footprint pairs meet this advisory.');
    if(spacing.excluded.length)append('Not checked (inclined, rotated or unresolved): '+spacing.excluded.join(', '));
    if(mapped?.reason)append(mapped.reason);
    if(mapped?.excluded.length)append('No current compatible WRC result map for: '+mapped.excluded.join(', '));
    if(showMap.checked&&!mapped?.map)append('No current estimated stress map; assign and calculate compatible WRC screens.');
    if(mapped?.map)append('Revision '+doc.revision+': estimated field from current nominal WRC inputs, not a native geometry or combined stress analysis. Check exact geometry status separately.');
  }
  function refresh(next){if(drag&&drag.doc!==next.doc)cancel();state=next;if(!drag)render();}
  function point(event,matrix,L){const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix);return toModel(L,p.x,p.y);}
  function cancel(){if(!drag)return;const id=drag.pointer;drag=null;if(slot.hasPointerCapture(id))slot.releasePointerCapture(id);render();}
  slot.addEventListener('pointerdown',event=>{
    const target=event.target.closest('[data-move]');if(!target||!state||event.button!==0)return;
    const index=Number(target.dataset.move),l=state.links[index];if(!l)return;
    const L=unrolledLayout(state.cases),matrix=target.closest('svg').getScreenCTM()?.inverse();if(!matrix||!L.ok)return;
    event.preventDefault();select(l.world?.id??l.trim.id);slot.focus({preventScroll:true});
    const anchor=positionOf(L,state.cases[index]),start=point(event,matrix,L);
    drag={doc:state.doc,link:l,index,L,matrix,anchor,start,pointer:event.pointerId,last:null,cases:state.cases};
    slot.setPointerCapture(event.pointerId);
  });
  slot.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    if(getDoc()!==drag.doc){cancel();return;}
    const {L,matrix,anchor,start,cases,index}=drag,p=point(event,matrix,L),raw={x:anchor.x+p.x-start.x,y:anchor.y+p.y-start.y};
    const radius=capture.value!==''&&capture.checkValidity()?Number(capture.value):0;
    const targets=cases.flatMap((c,i)=>i===index?[]:[{...positionOf(L,c),name:c.attachmentName}]);
    drag.last=snapMove(raw,{anchor,lock:event.shiftKey,snap:snap.checked&&!event.altKey,grid:L.grid,targets,capture:{x:radius/L.s,y:radius/L.sy},px:{x:L.s,y:L.sy},range:[0,L.span]});
    const moved=cases.map((c,i)=>i===index?{...c,attachmentStation:drag.last.x,attachmentAngle:drag.last.y}:c);
    slot.innerHTML=buildUnrolledHtml(moved,index,{layout:L,how:drag.last,id:'modeller-unrolled'});
  });
  slot.addEventListener('pointerup',event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    const d=drag;cancel();if(!d.last||getDoc()!==d.doc)return;
    try{apply(moveAssembly(d.doc,d.link,d.last.x,d.last.y));}catch(e){notice(e.message);}
  });
  slot.addEventListener('pointercancel',cancel);slot.addEventListener('lostpointercapture',cancel);
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&drag){event.preventDefault();cancel();return;}
    const target=event.target.closest('[data-move]');if(!target||!slot.contains(target)||!state||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const index=Number(target.dataset.move),l=state.links[index],L=unrolledLayout(state.cases),p=positionOf(L,state.cases[index]),axis=['ArrowLeft','ArrowRight'].includes(event.key)?'x':'y',dir=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
    p[axis]=event.shiftKey?p[axis]+dir*L.grid[axis]/10:nextGridLine(p[axis],L.grid[axis],dir);
    try{select(l.world?.id??l.trim.id);apply(moveAssembly(getDoc(),l,p.x,p.y));slot.querySelector('[data-move="'+index+'"]')?.focus();}catch(e){notice(e.message);}
  });
  for(const input of [snap,capture,ca,showMap])input.addEventListener('change',render);
  return {refresh,refreshResults:()=>{if(!drag)render();}};
}
