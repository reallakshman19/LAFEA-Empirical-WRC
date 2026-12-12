import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {nativeFaceAt,currentNativeFace} from './face-picking.js';
import {currentEdge} from './edge-picking.js';
import {pickScreenEdge} from './screen-edge-pick.js';
import {reusableDisplayBody} from './measurement-session.js';
import {DEFAULT_BODY_COLOR} from './view-style.js';
import {captureViewport,mountViewAxes} from './view-image.js';

/** Display-only tessellation. The exact analytic source is owned by the document. */
/** A body that failed to rebuild is drawn faded in this colour, from its last good build. */
const STALE_COLOR=0xd9822b;
export function sweepMesh(value, segments) {
  const { section, path } = value;
  const steps = path.kind === 'line-path' ? 1 : Math.max(2, Math.ceil(segments * path.angle / 360));
  const vertices = [], indices = [];
  const ring = segments + 1, surface = (steps + 1) * ring;
  const curved = path.kind === 'arc-path';
  for (const radius of [section.outer, section.inner]) {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      for (let j = 0; j <= segments; j++) {
        const v = 2 * Math.PI * j / segments;
        if (path.kind === 'line-path') {
          vertices.push(radius * Math.cos(v), radius * Math.sin(v), u * path.length);
        } else {
          const angle = u * path.angle * Math.PI / 180;
          const r = path.radius + radius * Math.cos(v);
          vertices.push(r * Math.cos(angle), r * Math.sin(angle), radius * Math.sin(v));
        }
      }
    }
  }
  const quad = (a,b,c,d,reverse) => {
    indices.push(...(reverse ? [a,c,b,a,d,c] : [a,b,c,a,c,d]));
  };
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < segments; j++) {
        const a = side * surface + i * ring + j;
        quad(a,a+1,a+ring+1,a+ring,(side === 1) !== curved);
      }
    }
  }
  for (const i of [0,steps]) {
    for (let j = 0; j < segments; j++) {
      const a = i * ring + j;
      quad(a,a+1,a+1+surface,a+surface,(i === 0) !== curved);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function mountViewport(host, onSelect,edgeOptions=()=>null,pointOptions=()=>false,onPoint=()=>{}) {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio,2));
  host.append(renderer.domElement);
  const axes=mountViewAxes(host);
  let colours=new Map();
  let camera = new THREE.PerspectiveCamera(45,1,0.1,10000),orthoHalf=1;
  camera.up.set(0,0,1);
  camera.position.set(400,-400,300);
  const controls = new OrbitControls(camera,renderer.domElement);
  const group = new THREE.Group();
  scene.add(group,new THREE.HemisphereLight(0xffffff,0x506070,2));
  const light = new THREE.DirectionalLight(0xffffff,2);
  light.position.set(3,-4,5);
  scene.add(light);
  const entries = new Map();
  let hidden=new Set(),xray=null;
  const draftGroup=new THREE.Group(),measurementGroup=new THREE.Group();scene.add(draftGroup,measurementGroup);
  let measurementPoints=[],measurementSignature=null;
  function clearMeasurement(){for(const m of [...measurementGroup.children]){measurementGroup.remove(m);m.geometry.dispose();m.material.dispose();}}
  function drawMeasurement(){const points=measurementPoints.filter(p=>!hidden.has(p.id)&&(!sectionPlane||sectionPlane.distanceToPoint(new THREE.Vector3(...p.position))>=0)&&entries.get(p.id)?.value?.key===p.key&&!entries.get(p.id)?.value?.stale&&entries.get(p.id)?.value?.generation===p.generation);
    const signature=JSON.stringify([points,measurementPoints.length]);if(signature===measurementSignature)return;measurementSignature=signature;clearMeasurement();
    if(points.length){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p.position))),dots=new THREE.Points(g,new THREE.PointsMaterial({color:0xffa000,size:9,sizeAttenuation:false,depthTest:false}));dots.renderOrder=6;measurementGroup.add(dots);if(points.length===measurementPoints.length&&points.length>1){const line=new THREE.Line(g.clone(),new THREE.LineBasicMaterial({color:0xffa000,depthTest:false}));line.renderOrder=5;measurementGroup.add(line);}}host.dataset.measurementPoints=String(points.length);
  }
  function showMeasurement(points){measurementPoints=points;drawMeasurement();render();}
  function clearDraft(){for(const m of [...draftGroup.children]){draftGroup.remove(m);m.geometry.dispose();m.material.dispose();}host.dataset.draftBodies='0';}
  function showDraft(drafts,segments){
    clearDraft();
    for(const {source,frame,rectangle} of drafts){
      let geometry;
      if(source.kind==='annular-sweep')geometry=sweepMesh(source,segments);
      else if(source.op==='solid-cylinder'){const {radius,length}=source.params;geometry=new THREE.CylinderGeometry(radius,radius,length,segments);geometry.rotateX(Math.PI/2);geometry.translate(0,0,length/2);}
      else if(rectangle){geometry=new THREE.BoxGeometry(rectangle.length,rectangle.width,rectangle.height);geometry.translate(0,0,rectangle.height/2);}
      else continue;
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x65cdb5,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}));
      if(frame){const matrix=new THREE.Matrix4().makeBasis(new THREE.Vector3(...frame.x),new THREE.Vector3(...frame.y),new THREE.Vector3(...frame.z));matrix.setPosition(...frame.origin);mesh.applyMatrix4(matrix);}
      draftGroup.add(mesh);
    }
    host.dataset.draftBodies=String(draftGroup.children.length);render();
  }
  const constructionGuide=new THREE.Group();scene.add(constructionGuide);
  let lastGuide=null;
  function showConstructionGuide(kind,value){
    if(lastGuide&&lastGuide.kind===kind&&lastGuide.value===value)return;
    lastGuide={kind,value};
    for(const line of [...constructionGuide.children]){constructionGuide.remove(line);line.geometry.dispose();line.material.dispose();}
    const add=(points,dashed)=>{
      const geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));
      const settings={color:0xffdc65,depthTest:false,depthWrite:false};
      const scale=Math.max(value.section.outer*0.12,0.01);
      const material=dashed?new THREE.LineDashedMaterial({...settings,dashSize:scale,gapSize:scale*0.55}):new THREE.LineBasicMaterial(settings);
      const line=new THREE.Line(geometry,material);line.computeLineDistances();line.renderOrder=7;constructionGuide.add(line);
    };
    if(value){
      const {path,section}=value,curved=path.kind==='arc-path';
      if(kind==='path'){
        add(curved?Array.from({length:65},(_,i)=>{const t=i/64*path.angle*Math.PI/180;return [path.radius*Math.cos(t),path.radius*Math.sin(t),0];}):[[0,0,0],[0,0,path.length]],true);
      }else if(kind==='section'){
        for(const radius of [section.outer,section.inner])add(Array.from({length:65},(_,i)=>{
          const t=i/64*2*Math.PI,x=radius*Math.cos(t),y=radius*Math.sin(t);
          return curved?[path.radius+x,0,y]:[x,y,0];
        }),false);
      }
    }
    host.dataset.constructionGuide=constructionGuide.children.length?kind:'';
    render();
  }
  let selected = null, selectedFace=null, edgeOverlay=null,sectionPlane=null,returnedOverlay=null, advisoryIds=[];
  const visibleHit=hit=>!hidden.has(hit.object.userData.featureId)&&(!sectionPlane||sectionPlane.distanceToPoint(hit.point)>=0);
  const stress=new THREE.Group();scene.add(stress);
  const stressLabels=document.createElement('div');stressLabels.className='model-stress-labels';host.append(stressLabels);
  const labels=[];
  function clearStress(){
    for(const object of [...stress.children]){stress.remove(object);object.geometry.dispose();object.material.dispose();}
    labels.length=0;stressLabels.replaceChildren();
  }
  function showStress(overlay){
    clearStress();
    host.dataset.stressPoints=String(overlay?.markers.length??0);
    host.dataset.stressTriangles=String(overlay?.colors.length??0);
    host.dataset.stressSurface=overlay?.surface??'';
    if(overlay?.positions.length){
      const geometry=new THREE.BufferGeometry(),rgb=[];
      for(const css of overlay.colors){const {r,g,b}=new THREE.Color(css);for(let i=0;i<3;i++)rgb.push(r,g,b);}
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(overlay.positions,3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.88,depthTest:overlay.surface!=='l',depthWrite:false}));
      mesh.renderOrder=4;stress.add(mesh);
    }
    for(const point of overlay?.markers??[]){
      const node=document.createElement('span');node.textContent=point.label;node.dataset.stressPoint=point.id;
      if(point.id===overlay.governingPoint)node.dataset.governing='true';
      node.title='WRC '+point.wrc.toFixed(3)+' MPa'+(Number.isFinite(point.fe)?' | Shell FE '+point.fe.toFixed(3)+' MPa':'');
      stressLabels.append(node);labels.push({node,position:new THREE.Vector3(...point.position)});
    }
    render();
  }
  function fitStress(){
    if(!labels.length)return;
    const box=new THREE.Box3().setFromPoints(labels.map(x=>x.position));
    const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const distance=Math.max(size.length()*2.8,1);
    const dir=new THREE.Vector3(center.x,center.y,0).normalize();
    controls.target.copy(center);camera.position.copy(center).addScaledVector(dir,distance);
    if(camera.isOrthographicCamera){orthoHalf=distance*.36;resize();}controls.update();render();
  }
  const render = () => {
    renderer.render(scene,camera);
    axes.draw(camera);
    for(const {node,position} of labels){
      const ndc=position.clone().project(camera);
      node.hidden=Math.abs(ndc.x)>1||Math.abs(ndc.y)>1||Math.abs(ndc.z)>1||(sectionPlane&&sectionPlane.distanceToPoint(position)<0);
      node.style.left=(ndc.x*.5+.5)*100+'%';node.style.top=(.5-ndc.y*.5)*100+'%';
    }
  };
  controls.addEventListener('change',render);
  const resize = () => {
    const width = Math.max(1,host.clientWidth), height = Math.max(1,host.clientHeight);
    renderer.setSize(width,height,false);
    if(camera.isOrthographicCamera){camera.left=-orthoHalf*width/height;camera.right=orthoHalf*width/height;camera.top=orthoHalf;camera.bottom=-orthoHalf;}
    else camera.aspect=width/height;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const dispose = entry => {
    group.remove(entry.mesh);
    entry.mesh.traverse(object => {
      object.geometry?.dispose();
      for(const material of Array.isArray(object.material)?object.material:[object.material])material?.dispose();
    });
  };
  const ray = new THREE.Raycaster();
  let start = null;
  renderer.domElement.addEventListener('pointerdown',event => { start = [event.clientX,event.clientY]; });
  renderer.domElement.addEventListener('pointerup',event => {
    const down=start;start=null;if(event.button!==0||!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>4)return;
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
    if(pointOptions()){const point=ray.intersectObjects(group.children,true).find(visibleHit);if(point)onPoint(point.object.userData.featureId,point.object.userData.meshKey,point.point.toArray());return;}
    const edgeTolerance=edgeOptions();
    if(edgeTolerance!==null){const edge=pickScreenEdge(new Map([...entries].filter(([id])=>!hidden.has(id))),camera,ray,group.children.filter(g=>g.visible),rect,event,edgeTolerance,sectionPlane);if(edge)onSelect(edge.id,null,edge.pick);return;}
    const hit = ray.intersectObjects(group.children,true).find(visibleHit);
    if (hit) {
      const {featureId,meshKey,faceGroups}=hit.object.userData;
      onSelect(featureId,nativeFaceAt(faceGroups,meshKey,hit.faceIndex));
    }
  });
  renderer.domElement.addEventListener('pointercancel',()=>{start=null;});
  function clearReturned(){
    if(!returnedOverlay)return;
    scene.remove(returnedOverlay);returnedOverlay.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});returnedOverlay=null;
  }
  function showReturnedMesh(bundle,region=''){
    clearReturned();
    if(bundle){
      returnedOverlay=new THREE.Group();const selectedRegion=region?JSON.parse(region):null;
      for(const mesh of bundle.meshes){
        if(selectedRegion&&selectedRegion[0]!==mesh.bodyId)continue;
        if(selectedRegion?.[2]==='loop'){
          const loop=mesh.boundaryLoops?.find(l=>l.id===selectedRegion[1]),nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p]));
          if(loop&&loop.nodeIds.every(id=>nodes.has(id))){const positions=loop.nodeIds.flatMap(id=>nodes.get(id));const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));const line=new THREE.LineLoop(geometry,new THREE.LineBasicMaterial({color:0xff9e31,depthTest:false}));line.renderOrder=4;returnedOverlay.add(line);}continue;
        }
        const triangles=selectedRegion?mesh.regions.find(r=>r.id===selectedRegion[1])?.triangles:mesh.boundaryTriangles;
        if(!Array.isArray(triangles)||!Array.isArray(mesh.nodes))continue;
        const nodes=new Map(mesh.nodes.map(([id,...p])=>[id,p])),positions=[],indices=[],local=new Map();
        for(const tri of triangles){if(tri.length!==3||tri.some(id=>!nodes.has(id)||nodes.get(id).length!==3||!nodes.get(id).every(Number.isFinite)))continue;
          for(const id of tri){if(!local.has(id)){local.set(id,positions.length/3);positions.push(...nodes.get(id));}indices.push(local.get(id));}}
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
        const overlay=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:mesh.qualityHighlight?0xff503a:0x18b7a1,wireframe:true,depthTest:false,transparent:true,opacity:0.72}));overlay.renderOrder=3;returnedOverlay.add(overlay);
      }
      scene.add(returnedOverlay);
    }
    host.dataset.returnedMesh=returnedOverlay?'visible':'hidden';render();
  }
  function clearEdge(){
    if(edgeOverlay){scene.remove(edgeOverlay);edgeOverlay.geometry.dispose();edgeOverlay.material.dispose();edgeOverlay=null;}delete host.dataset.highlightedEdge;
  }
  function highlightEdge(id,pick){
    clearEdge();
    const value=hidden.has(id)?null:entries.get(id)?.value;
    const edge=currentEdge(pick,value?.key,value?.mesh?.edgeGroups);
    if(edge){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(value.mesh.edgeLines.slice(edge.start*3,(edge.start+edge.count)*3),3));
      edgeOverlay=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xff6d00,depthTest:false}));
      edgeOverlay.renderOrder=2;scene.add(edgeOverlay);host.dataset.highlightedEdge=id;
    }
    render();
  }
  function select(id,pick=null) {
    clearEdge();
    selected=id;selectedFace=pick;host.dataset.highlightedBody=entries.has(id)&&!hidden.has(id)?id:'';
    host.dataset.advisoryBodies=JSON.stringify(advisoryIds.filter(id=>entries.has(id)&&!hidden.has(id)));
    for(const [key,entry] of entries)entry.mesh.traverse(object=>{
      if(!object.material)return;
      const slot=advisoryIds.indexOf(key),base=colours.get(key)??DEFAULT_BODY_COLOR;
      const color=entry.value.stale?STALE_COLOR:slot===0?0x61d1e4:slot===1?0xd998ff:base;
      if(Array.isArray(object.material)){
        object.material[0].color.set(color);
        object.material[1].color.set(color);
        const face=currentNativeFace(selectedFace,entry.value.key,entry.value.mesh.faceGroups);
        for(const g of object.geometry.groups)g.materialIndex=slot<0&&key===selected&&(!face||g.start===face.start)?1:0;
      }else{
        object.material.color.set(color);
        object.material.emissive.set(slot<0&&key===selected&&!entry.value.stale?0x502500:0);
      }
    });
    host.dataset.bodyColours=JSON.stringify([...entries].map(([key,entry])=>{
      const material=entry.mesh.children[0].material;
      return [key,(Array.isArray(material)?material[0]:material).color.getHexString()];
    }));
    render();
  }
  function fit(ids=null) {
    const box = new THREE.Box3();
    for(const [id,entry] of entries)if(!hidden.has(id)&&(!ids||ids.includes(id)))box.expandByObject(entry.mesh);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length()/2,0.01);
    const aspect=Math.max(1,host.clientWidth)/Math.max(1,host.clientHeight);
    const half = Math.min(Math.PI/8,Math.atan(Math.tan(Math.PI/8)*aspect));
    const distance = radius/Math.sin(half)*1.15;
    if(camera.isOrthographicCamera){orthoHalf=radius*1.15*Math.max(1,1/aspect);camera.zoom=1;camera.left=-orthoHalf*aspect;camera.right=orthoHalf*aspect;camera.top=orthoHalf;camera.bottom=-orthoHalf;}
    const direction = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(center).addScaledVector(direction,distance);
    camera.near = Math.max(radius/10000,0.00001);
    camera.far = distance+radius*10;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
    render();
  }
  function applyXray(){for(const entry of entries.values())entry.mesh.traverse(o=>{if(!o.material)return;for(const material of Array.isArray(o.material)?o.material:[o.material]){const opacity=entry.value.stale?0.35:(xray??1);const transparent=opacity<1;if(material.transparent!==transparent)material.needsUpdate=true;material.opacity=opacity;material.transparent=transparent;material.depthWrite=!transparent;}});host.dataset.xray=xray===null?'off':'on';}
  function applyVisibility(draw=true){for(const [id,entry] of entries)entry.mesh.visible=!hidden.has(id);host.dataset.hidden=[...hidden].filter(id=>entries.has(id)).sort().join(',');if(hidden.has(selected))clearEdge();drawMeasurement();if(draw)render();}
  resize();
  return {
    sync(values, segments, bodyPalette=new Map()) {
      colours=bodyPalette;
      const solids = new Map([...values].filter(([,v])=>['annular-sweep','sphere-shell','brep'].includes(v.kind)));
      const empty = entries.size === 0;
      for (const [id,entry] of entries) {
        const value=solids.get(id);
        if (reusableDisplayBody(value,entry.value) && segments === entry.segments) continue;
        dispose(entry); entries.delete(id);
      }
      for (const [id,value] of solids) {
        if (entries.has(id)) continue;
        const mesh = new THREE.Group();
        let geoms;
        if(value.kind==='brep'){
          const geometry=new THREE.BufferGeometry();
          geometry.setAttribute('position',new THREE.BufferAttribute(value.mesh.vertices,3));
          geometry.setIndex(new THREE.BufferAttribute(value.mesh.triangles,1));
          if(value.mesh.normals.length===value.mesh.vertices.length)geometry.setAttribute('normal',new THREE.BufferAttribute(value.mesh.normals,3));
          else geometry.computeVertexNormals();
          geoms=[geometry];
        }else geoms=value.kind === 'annular-sweep' ? [sweepMesh(value,segments)] :
          [new THREE.SphereGeometry(value.outer,segments,Math.max(4,segments/2)),new THREE.SphereGeometry(value.inner,segments,Math.max(4,segments/2))];
        for (const geometry of geoms) {
          const item = new THREE.Mesh(geometry,value.stale
            ?new THREE.MeshStandardMaterial({color:STALE_COLOR,side:THREE.DoubleSide,transparent:true,opacity:0.35,depthWrite:false})
            :new THREE.MeshStandardMaterial({color:DEFAULT_BODY_COLOR,side:THREE.DoubleSide}));
          item.userData.featureId = id;
          if(value.kind==='brep'&&value.mesh.faceGroups?.length&&!value.stale){
            item.userData.meshKey=value.key;
            item.userData.faceGroups=value.mesh.faceGroups;
            for(const g of value.mesh.faceGroups)geometry.addGroup(g.start,g.count,0);
            item.material=[item.material,new THREE.MeshStandardMaterial({color:DEFAULT_BODY_COLOR,emissive:0x502500,side:THREE.DoubleSide})];
          }
          mesh.add(item);
        }
        group.add(mesh);
        entries.set(id,{mesh,value,segments});
      }
      applyXray();applyVisibility(false);select(selected,selectedFace);
      if (empty && entries.size) fit();
    },
    setAxes(visible){axes.set(visible);render();},
    capture:({includeLabels=true}={})=>captureViewport(resize,renderer.domElement,host,axes,camera,includeLabels?labels:[]),
    select, fit, showStress, fitStress, highlightEdge,showReturnedMesh,showDraft,showMeasurement,showConstructionGuide,
    setAdvisory(ids){advisoryIds=ids;select(selected,selectedFace);},
    drawnIds:()=>[...entries.keys()],setHidden(ids){const next=new Set(ids);if(next.size===hidden.size&&[...next].every(id=>hidden.has(id)))return;hidden=next;applyVisibility(false);select(selected,selectedFace);},
    setXray(opacity){if(opacity!==null&&(!Number.isFinite(opacity)||opacity<=0||opacity>=1))throw Error('X-ray opacity must be between zero and one');xray=opacity;applyXray();render();},
    section(axis,offset){
      const normals={x:[1,0,0],y:[0,1,0],z:[0,0,1]};
      sectionPlane=normals[axis]&&Number.isFinite(offset)?new THREE.Plane(new THREE.Vector3(...normals[axis]),-offset):null;
      renderer.clippingPlanes=sectionPlane?[sectionPlane]:[];clearEdge();drawMeasurement();render();
    },
    projection(kind){
      if((kind==='orthographic')===camera.isOrthographicCamera)return;
      const next=kind==='orthographic'?new THREE.OrthographicCamera(-1,1,1,-1,.1,10000):new THREE.PerspectiveCamera(45,1,.1,10000);
      next.position.copy(camera.position);next.up.copy(camera.up);next.quaternion.copy(camera.quaternion);camera=next;controls.object=next;resize();fit();
    },
    alignedView(axis){
      const directions={front:[0,-1,0],side:[1,0,0],top:[0,0,1],iso:[1,-1,0.75]};
      if(!directions[axis])return;
      const direction=new THREE.Vector3(...directions[axis]).normalize();
      const distance=Math.max(camera.position.distanceTo(controls.target),1);
      camera.up.set(0,axis==='top'?1:0,axis==='top'?0:1);
      camera.position.copy(controls.target).addScaledVector(direction,distance);
      camera.lookAt(controls.target);controls.update();fit();
    },
    destroy() {
      observer.disconnect();
      controls.dispose();clearEdge();clearReturned();clearDraft();clearMeasurement();clearStress();stressLabels.remove();axes.destroy();
      for (const entry of entries.values()) dispose(entry);
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
