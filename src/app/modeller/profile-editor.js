/** Coordinate table and live SVG profile share the existing operation field. */
export function mountProfileEditor(host,input){
  const wrap=document.createElement('section'),caption=document.createElement('p'),table=document.createElement('div');
  caption.textContent='Profile vertices in mm; the final side closes automatically.';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','100%');svg.setAttribute('height','180');svg.setAttribute('role','img');svg.setAttribute('aria-label','Profile preview');
  const add=document.createElement('button');add.type='button';add.textContent='Add vertex';
  const x=document.createElement('input'),y=document.createElement('input');
  for(const [node,label] of [[x,'New vertex X (mm)'],[y,'New vertex Y (mm)']]){node.type='number';node.step='any';node.setAttribute('aria-label',label);node.placeholder=label;}
  const info=document.createElement('p');info.setAttribute('role','status');
  function read(){try{const p=JSON.parse(input.value||'[]');if(Array.isArray(p)&&p.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)))return p;}catch{/* visible diagnostic below */}return null;}
  function write(p){input.value=JSON.stringify(p);draw();}
  function draw(){
    const p=read();table.replaceChildren();svg.replaceChildren();
    info.textContent=p?'Vertices: '+p.length:'Invalid coordinate list; edit the source coordinates.';
    if(!p)return;
    p.forEach((point,i)=>{
      const row=document.createElement('div');
      for(let axis=0;axis<2;axis++){const n=document.createElement('input');n.type='number';n.step='any';n.value=point[axis];n.setAttribute('aria-label','Vertex '+(i+1)+' '+(axis?'Y':'X'));n.addEventListener('change',()=>{if(n.value!==''&&Number.isFinite(Number(n.value))){const next=read();next[i][axis]=Number(n.value);write(next);}});row.append(n);}
      const del=document.createElement('button');del.type='button';del.textContent='Remove '+(i+1);del.addEventListener('click',()=>{const next=read();next.splice(i,1);write(next);});row.append(del);table.append(row);
    });
    if(!p.length)return;
    const xs=p.map(v=>v[0]),ys=p.map(v=>-v[1]),loX=Math.min(...xs),loY=Math.min(...ys),w=Math.max(...xs)-loX,h=Math.max(...ys)-loY;
    const span=Math.max(w,h,1),pad=span*.12;
    svg.setAttribute('viewBox',[loX-pad,loY-pad,w+2*pad,h+2*pad].join(' '));
    const shape=document.createElementNS(svg.namespaceURI,'polygon');
    shape.setAttribute('points',p.map(([a,b])=>a+','+(-b)).join(' '));shape.setAttribute('fill','rgba(59,130,246,.15)');shape.setAttribute('stroke','currentColor');shape.setAttribute('stroke-width',String(span*.012));svg.append(shape);
    p.forEach(([a,b],i)=>{const dot=document.createElementNS(svg.namespaceURI,'circle');dot.setAttribute('cx',a);dot.setAttribute('cy',-b);dot.setAttribute('r',span*.025);dot.setAttribute('fill','currentColor');dot.dataset.vertex=String(i);dot.style.cursor='move';dot.style.touchAction='none';svg.append(dot);
      dot.addEventListener('pointerdown',event=>{event.preventDefault();const m=svg.getScreenCTM()?.inverse(),next=read();if(!m||!next)return;dot.setPointerCapture(event.pointerId);const move=e=>{const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);next[i]=[point.x,-point.y];dot.setAttribute('cx',point.x);dot.setAttribute('cy',point.y);shape.setAttribute('points',next.map(([x,y])=>x+','+(-y)).join(' '));};const finish=e=>{dot.removeEventListener('pointermove',move);dot.removeEventListener('pointerup',finish);dot.removeEventListener('pointercancel',cancel);move(e);write(next);};const cancel=()=>draw();dot.addEventListener('pointermove',move);dot.addEventListener('pointerup',finish);dot.addEventListener('pointercancel',cancel);});
    });
  }
  add.addEventListener('click',()=>{const p=read();if(p&&x.value!==''&&y.value!==''&&Number.isFinite(Number(x.value))&&Number.isFinite(Number(y.value))){write([...p,[Number(x.value),Number(y.value)]]);x.value='';y.value='';}});
  input.addEventListener('input',draw);wrap.append(caption,svg,table,x,y,add,info);host.append(wrap);draw();
}
