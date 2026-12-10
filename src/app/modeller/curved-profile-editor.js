import {circularSegment} from './curved-profile.js';
/** Structured append/remove controls edit the authoritative wire field, not a second sketch store. */
export function mountCurvedProfileEditor(host,input){
  const wrap=document.createElement('section'),list=document.createElement('div'),notice=document.createElement('p');
  notice.setAttribute('role','status');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','100%');svg.setAttribute('height','160');svg.setAttribute('role','img');svg.setAttribute('aria-label','Curved profile preview');
  const kind=document.createElement('select');kind.setAttribute('aria-label','Profile segment type');kind.add(new Option('Line','line'));kind.add(new Option('Circular arc','arc'));
  const controls=new Map();let editing=null;
  for(const [key,label] of [['ax','Start X'],['ay','Start Y'],['mx','Through X'],['my','Through Y'],['bx','End X'],['by','End Y']]){
    const l=document.createElement('label'),n=document.createElement('input');l.textContent=label+' (mm)';n.type='number';n.step='any';n.setAttribute('aria-label','Segment '+label+' (mm)');l.append(n);controls.set(key,n);wrap.append(l);
  }
  const sync=()=>{for(const key of ['mx','my'])controls.get(key).parentElement.hidden=kind.value!=='arc';};
  kind.addEventListener('change',sync);sync();wrap.prepend(kind);
  function read(){try{const value=JSON.parse(input.value||'[]');return Array.isArray(value)?value:null;}catch{return null;}}
  function resetEdit(){editing=null;add.textContent='Append profile segment';}
  function write(rows){input.value=JSON.stringify(rows);draw();}
  function draw(){
    list.replaceChildren();svg.replaceChildren();const rows=read();notice.textContent=rows?'Segments: '+rows.length+'; close the wire before applying.':'Invalid segment JSON.';
    if(!rows)return;
    const bounds=[],paths=[];
    for(const [i,s] of rows.entries()){
      const row=document.createElement('div'),del=document.createElement('button');del.type='button';del.textContent='Remove segment '+(i+1);
      const caption=document.createElement('span');caption.textContent=(i+1)+': '+(s?.m?'Arc':'Line')+' '+JSON.stringify(s?.a)+' → '+JSON.stringify(s?.b);
      const edit=document.createElement('button');edit.type='button';edit.textContent='Edit segment '+(i+1);
      edit.addEventListener('click',()=>{const next=read()?.[i];if(!next)return;editing=i;kind.value=next.m?'arc':'line';sync();for(const key of ['a','m','b'])for(const [j,axis] of ['x','y'].entries())controls.get(key+axis).value=next[key]?.[j]??'';add.textContent='Update profile segment';});
      del.addEventListener('click',()=>{const next=read();if(next){next.splice(i,1);resetEdit();write(next);}});row.append(caption,edit,del);list.append(row);
      if(!s||![s.a,s.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))continue;
      bounds.push(s.a,s.b);let d='M '+s.a[0]+' '+(-s.a[1]);
      try{if(s.m){const {center,radius,sweep}=circularSegment(s.a,s.m,s.b);bounds.push([center[0]-radius,center[1]-radius],[center[0]+radius,center[1]+radius]);d+=' A '+radius+' '+radius+' 0 '+(Math.abs(sweep)>Math.PI?1:0)+' '+(sweep>0?0:1)+' '+s.b[0]+' '+(-s.b[1]);}else d+=' L '+s.b[0]+' '+(-s.b[1]);paths.push(d);}catch(error){notice.textContent='Segment '+(i+1)+': '+error.message;}
    }
    if(!bounds.length)return;const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>-p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,span=Math.max(w,h,1),pad=span*.1;
    svg.setAttribute('viewBox',[x-pad,y-pad,w+2*pad,h+2*pad].join(' '));
    for(const d of paths){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width',String(span*.01));svg.append(path);}
  }
  const add=document.createElement('button');add.type='button';add.textContent='Append profile segment';
  add.addEventListener('click',()=>{
    const rows=read(),keys=kind.value==='arc'?['ax','ay','mx','my','bx','by']:['ax','ay','bx','by'];
    if(!rows||keys.some(k=>controls.get(k).value===''||!Number.isFinite(Number(controls.get(k).value)))){notice.textContent='Enter all segment coordinates explicitly.';return;}
    const p=k=>[Number(controls.get(k+'x').value),Number(controls.get(k+'y').value)];
    const segment={a:p('a'),b:p('b'),...(kind.value==='arc'?{m:p('m')}:{})};
    if(editing===null)rows.push(segment);else if(editing<rows.length)rows[editing]=segment;else{resetEdit();notice.textContent='Selected segment no longer exists.';return;}
    resetEdit();write(rows);
  });
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel segment edit';cancel.addEventListener('click',resetEdit);
  input.addEventListener('input',()=>{resetEdit();draw();});wrap.append(add,cancel,svg,list,notice);host.append(wrap);draw();
}
