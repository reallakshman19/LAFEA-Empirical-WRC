import {Vector3} from 'three';

const vectors=[
  ['X','#ff7e78',new Vector3(1,0,0)],
  ['Y','#9bde85',new Vector3(0,1,0)],
  ['Z','#87c8ff',new Vector3(0,0,1)]
];
const svgNS='http://www.w3.org/2000/svg';
const axisGlyphs=camera=>{
  const inverse=camera.quaternion.clone().invert();
  return vectors.map(([label,color,axis])=>{
    const p=axis.clone().applyQuaternion(inverse),dx=25*p.x,dy=-25*p.y,d=Math.hypot(dx,dy);
    const x=40+dx,y=40+dy,pole=d<3;
    return {label,color,x,y,pole,front:p.z>0,depth:p.z,tx:pole?48:x+dx/d*8,ty:pole?32:y+dy/d*8};
  }).sort((a,b)=>a.depth-b.depth);
};
export function mountViewAxes(host) {
  const el=(tag,attributes={})=>{
    const node=document.createElementNS(svgNS,tag);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
    return node;
  };
  const element=el('svg',{viewBox:'0 0 80 80',role:'img','aria-label':'Global orientation: X red, Y green, Z blue'});
  element.classList.add('model-view-axes');element.toggleAttribute('hidden',true);host.append(element);
  const bg=el('circle',{cx:40,cy:40,r:38,fill:'#142233e8'});
  const items=new Map(vectors.map(([label,color])=>{
    const group=el('g'),line=el('line',{x1:40,y1:40,stroke:color,'stroke-width':2,'stroke-linecap':'round'});
    const dot=el('circle',{stroke:color}),text=el('text',{fill:color,'text-anchor':'middle','dominant-baseline':'central',
      'font-family':'system-ui','font-size':10,'font-weight':'bold'});
    text.textContent=label;group.append(line,dot,text);
    return [label,{group,line,dot,text}];
  }));
  element.append(bg,...[...items.values()].map(i=>i.group));
  function draw(camera) {
    if(element.hasAttribute('hidden'))return;
    for(const g of axisGlyphs(camera)){
      const {group,line,dot,text}=items.get(g.label);
      line.setAttribute('x2',g.x);line.setAttribute('y2',g.y);line.style.display=g.pole?'none':'';
      dot.setAttribute('cx',g.pole?40:g.x);dot.setAttribute('cy',g.pole?40:g.y);
      dot.setAttribute('r',g.pole?3:2.4);dot.setAttribute('fill',g.pole&&!g.front?'none':g.color);
      text.setAttribute('x',g.tx);text.setAttribute('y',g.ty);element.append(group);
    }
  }
  function paint(ctx,camera,x,y) {
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='#142233e8';ctx.beginPath();ctx.arc(40,40,38,0,Math.PI*2);ctx.fill();
    for(const g of axisGlyphs(camera)){
      ctx.strokeStyle=ctx.fillStyle=g.color;ctx.lineWidth=2;ctx.lineCap='round';
      if(!g.pole){ctx.beginPath();ctx.moveTo(40,40);ctx.lineTo(g.x,g.y);ctx.stroke();}
      ctx.beginPath();ctx.arc(g.pole?40:g.x,g.pole?40:g.y,g.pole?3:2.4,0,Math.PI*2);
      if(!g.pole||g.front)ctx.fill();else ctx.stroke();
      ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(g.label,g.tx,g.ty);
    }
    ctx.restore();
  }
  return {element,draw,paint,set(visible){element.toggleAttribute('hidden',!visible);host.dataset.axes=visible?'on':'off';},
    destroy:()=>element.remove()};
}
export function captureViewport(render,base,host,axes,camera,labels) {
  if(!base.clientWidth||!base.clientHeight)return Promise.reject(Error('Open a visible 3D view before exporting.'));
  render(); // Read synchronously in the render task; no preserved WebGL buffer during everyday use.
  const output=document.createElement('canvas');
  output.width=base.width;output.height=base.height;
  const ctx=output.getContext('2d');
  if(!ctx)return Promise.reject(Error('PNG capture unavailable.'));
  const rect=base.getBoundingClientRect();
  ctx.scale(output.width/rect.width,output.height/rect.height);
  ctx.fillStyle=getComputedStyle(host).backgroundColor;
  ctx.fillRect(0,0,rect.width,rect.height);
  ctx.drawImage(base,0,0,rect.width,rect.height);
  if(!axes.element.hasAttribute('hidden')){
    const b=axes.element.getBoundingClientRect();
    axes.paint(ctx,camera,b.left-rect.left,b.top-rect.top);
  }
  for(const {node} of labels){
    if(node.hidden)continue;
    const b=node.getBoundingClientRect(),style=getComputedStyle(node),x=b.left-rect.left,y=b.top-rect.top;
    ctx.fillStyle=style.backgroundColor;ctx.fillRect(x,y,b.width,b.height);
    ctx.strokeStyle=style.borderColor;ctx.lineWidth=1;ctx.strokeRect(x,y,b.width,b.height);
    ctx.beginPath();ctx.arc(x-5,y+b.height/2,2.5,0,Math.PI*2);ctx.fillStyle=style.borderColor;ctx.fill();
    ctx.fillStyle=style.color;ctx.font=style.font||'11px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText(node.textContent,x+6,y+b.height/2);
  }
  return new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(Error('PNG encoding failed.')),'image/png'));
}
