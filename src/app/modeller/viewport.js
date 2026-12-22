import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {nativeFaceAt,currentNativeFace} from './face-picking.js';
import {currentEdge} from './edge-picking.js';
import {pickScreenEdge} from './screen-edge-pick.js';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {analyticGeometry,sweepMesh} from './display-geometry.js';

/** A body that failed to rebuild is drawn faded in this colour, from its last good build. */
const STALE_COLOR=0xd9822b;
export function mountViewport(host, onSelect,edgeOptions=()=>null) {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio,2));
  host.append(renderer.domElement);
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
  const draftGroup=new THREE.Group();scene.add(draftGroup);
  function clearDraft(){for(const m of [...draftGroup.children]){draftGroup.remove(m);m.geometry.dispose();m.material.dispose();}host.dataset.draftBodies='0';}
  const matrixOf=frame=>new THREE.Matrix4().makeBasis(new THREE.Vector3(...frame.x),new THREE.Vector3(...frame.y),new THREE.Vector3(...frame.z)).setPosition(...frame.origin);
  function showDraft(drafts,segments){
    clearDraft();
    for(const {source,frame} of drafts){
      const geometry=analyticGeometry(source,segments);
      if(!geometry)continue;
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x65cdb5,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}));
      if(frame)mesh.applyMatrix4(matrixOf(frame));
      draftGroup.add(mesh);
    }
    host.dataset.draftBodies=String(draftGroup.children.length);render();
  }
  // Marks: what is selected but is not a finished body (gold), and where an attachment misses its host (red).
  const MARK_COLOR={selection:0xe9a842,warning:0xff5a4a},markGroups={};
  for(const layer of Object.keys(MARK_COLOR)){markGroups[layer]=new THREE.Group();scene.add(markGroups[layer]);}
  function clearMarks(layer){
    for(const item of [...markGroups[layer].children]){markGroups[layer].remove(item);item.geometry.dispose();item.material.dispose();}
    host.dataset[layer+'Marks']='';
  }
  function markSolid(geometry,color,opacity){
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthTest:false,side:THREE.DoubleSide}));
    mesh.renderOrder=5;return mesh;
  }
  function markLine(points,color){
    const line=new Line2(new LineGeometry().setPositions(points.flat()),new LineMaterial({color,linewidth:3,depthTest:false}));
    line.renderOrder=6;return line;
  }
  function markObjects(mark,color,segments){
    if(mark.type==='line')return [markLine(mark.closed?[...mark.points,mark.points[0]]:mark.points,color)];
    if(mark.type==='arrow'){
      const at=t=>mark.from.map((v,i)=>v+mark.direction[i]*mark.length*t),turn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...mark.direction));
      const head=t=>{const h=mark.length*.16,cone=markSolid(new THREE.ConeGeometry(h*.38,h,16),color,1);cone.quaternion.copy(turn);cone.position.set(...at(t));return cone;};
      return [markLine([at(0),at(.9)],color),head(.92),...(mark.double?[head(.76)]:[])];
    }
    if(mark.type==='body'){
      let geometry;
      if(mark.mesh){geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(mark.mesh.vertices,3));geometry.setIndex(new THREE.BufferAttribute(mark.mesh.triangles,1));}
      else geometry=analyticGeometry(mark.value,segments);
      if(!geometry)return [];
      const mesh=markSolid(geometry,color,.4);mesh.applyMatrix4(matrixOf(mark.frame));return [mesh];
    }
    const mesh=entries.get(mark.body)?.value.mesh,groups=mesh?.faceGroups?.filter(g=>mark.faceIds.includes(g.faceId))??[];
    if(!groups.length)return [];
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(mesh.vertices,3));
    geometry.setIndex(groups.flatMap(g=>[...mesh.triangles.slice(g.start,g.start+g.count)]));
    return [markSolid(geometry,color,.55)];
  }
  /** `layer` is 'selection' or 'warning'; the marks come from selection-marks.js. */
  function showMarks(layer,marks,segments){
    clearMarks(layer);
    const drawn=[];
    for(const mark of marks){const items=markObjects(mark,MARK_COLOR[layer],segments);if(items.length){markGroups[layer].add(...items);drawn.push(mark.type);}}
    host.dataset[layer+'Marks']=drawn.join(' ');render();
  }
  let selected = null, selectedFace=null, edgeOverlay=null,sectionPlane=null,returnedOverlay=null;
  const visibleHit=hit=>!sectionPlane||sectionPlane.distanceToPoint(hit.point)>=0;
  const render = () => renderer.render(scene,camera);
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
    if (!start || Math.hypot(event.clientX-start[0],event.clientY-start[1]) > 4) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
    const edgeTolerance=edgeOptions();
    if(edgeTolerance!==null){const edge=pickScreenEdge(entries,camera,ray,group.children,rect,event,edgeTolerance,sectionPlane);if(edge)onSelect(edge.id,null,edge.pick);return;}
    const hit = ray.intersectObjects(group.children,true).find(visibleHit);
    if (hit) {
      const {featureId,meshKey,faceGroups}=hit.object.userData;
      onSelect(featureId,nativeFaceAt(faceGroups,meshKey,hit.faceIndex));
    }
  });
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
    if(edgeOverlay){scene.remove(edgeOverlay);edgeOverlay.geometry.dispose();edgeOverlay.material.dispose();edgeOverlay=null;}
  }
  function highlightEdge(id,pick){
    clearEdge();
    const value=entries.get(id)?.value;
    const edge=currentEdge(pick,value?.key,value?.mesh?.edgeGroups);
    if(edge){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(value.mesh.edgeLines.slice(edge.start*3,(edge.start+edge.count)*3),3));
      edgeOverlay=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xff6d00,depthTest:false}));
      edgeOverlay.renderOrder=2;scene.add(edgeOverlay);
    }
    render();
  }
  function select(id,pick=null) {
    clearEdge();
    selected=id;selectedFace=pick;
    for(const [key,entry] of entries)entry.mesh.traverse(object=>{
      if(!object.material)return;
      if(Array.isArray(object.material)){
        const face=currentNativeFace(selectedFace,entry.value.key,entry.value.mesh.faceGroups);
        for(const g of object.geometry.groups)g.materialIndex=key===selected&&(!face||g.start===face.start)?1:0;
      }else object.material.color.set(entry.value.stale?STALE_COLOR:key===selected?0xe9a842:0x7baac9);
    });
    render();
  }
  function fit() {
    const box = new THREE.Box3().setFromObject(group);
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
  resize();
  return {
    sync(values, segments) {
      const solids = new Map([...values].filter(([,v])=>['annular-sweep','sphere-shell','brep'].includes(v.kind)));
      const empty = entries.size === 0;
      for (const [id,entry] of entries) {
        const value=solids.get(id);
        if ((value === entry.value || (value?.kind==='brep' && entry.value.kind==='brep' && value.key===entry.value.key)) && segments === entry.segments) continue;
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
            :new THREE.MeshStandardMaterial({color:0x7baac9,side:THREE.DoubleSide}));
          item.userData.featureId = id;
          if(value.kind==='brep'&&value.mesh.faceGroups?.length&&!value.stale){
            item.userData.meshKey=value.key;
            item.userData.faceGroups=value.mesh.faceGroups;
            for(const g of value.mesh.faceGroups)geometry.addGroup(g.start,g.count,0);
            item.material=[item.material,new THREE.MeshStandardMaterial({color:0xe9a842,side:THREE.DoubleSide})];
          }
          mesh.add(item);
        }
        group.add(mesh);
        entries.set(id,{mesh,value,segments});
      }
      host.dataset.displayTriangles=String([...entries.values()].reduce((sum,e)=>sum+(e.value.mesh?.triangles.length??0)/3,0));
      select(selected,selectedFace);
      if (empty && entries.size) fit();
    },
    select, fit, highlightEdge,showReturnedMesh,showDraft,showMarks,
    section(axis,offset){
      const normals={x:[1,0,0],y:[0,1,0],z:[0,0,1]};
      sectionPlane=normals[axis]&&Number.isFinite(offset)?new THREE.Plane(new THREE.Vector3(...normals[axis]),-offset):null;
      renderer.clippingPlanes=sectionPlane?[sectionPlane]:[];clearEdge();render();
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
      controls.dispose();clearEdge();clearReturned();clearDraft();clearMarks('selection');clearMarks('warning');
      for (const entry of entries.values()) dispose(entry);
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
