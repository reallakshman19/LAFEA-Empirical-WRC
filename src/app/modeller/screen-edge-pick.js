import * as THREE from 'three';
export function segmentProximity(px,py,ax,ay,bx,by){
  const dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy;
  if(!Number.isFinite(d)||d===0)return null;
  const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/d));
  return {t,distance:Math.hypot(px-ax-t*dx,py-ay-t*dy)};
}
/** Native tessellated edge hit test in screen pixels; the face ray verifies visible depth. */
export function pickScreenEdge(entries,camera,ray,children,rect,event,tolerance,sectionPlane=null){
  if(!Number.isFinite(tolerance)||tolerance<=0)return null;
  const px=event.clientX-rect.left,py=event.clientY-rect.top;
  const ndc=new THREE.Vector2(),a=new THREE.Vector3(),b=new THREE.Vector3(),point=new THREE.Vector3();
  const candidates=[];
  camera.updateMatrixWorld();
  for(const [id,entry] of entries){
    const value=entry.value,mesh=value.mesh;
    if(!entry.mesh.visible||!mesh?.edgeGroups?.length)continue;
    const lines=mesh.edgeLines;
    for(const edge of mesh.edgeGroups){
      let best=null;
      for(let j=edge.start*3;j<(edge.start+edge.count)*3;j+=6){
        a.fromArray(lines,j).project(camera);b.fromArray(lines,j+3).project(camera);
        if(a.z< -1||a.z>1||b.z< -1||b.z>1)continue;
        const hit=segmentProximity(px,py,(a.x+1)*rect.width/2,(1-a.y)*rect.height/2,(b.x+1)*rect.width/2,(1-b.y)*rect.height/2);
        if(!hit||hit.distance>tolerance||best&&hit.distance>=best.distance)continue;
        const t=hit.t;best={distance:hit.distance,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
      }
      if(best)candidates.push({...best,id,pick:{...edge,key:value.key}});
    }
  }
  candidates.sort((a,b)=>a.distance-b.distance||a.z-b.z);
  for(const c of candidates){
    ndc.set(c.x,c.y);ray.setFromCamera(ndc,camera);
    point.set(c.x,c.y,c.z).unproject(camera);
    if(sectionPlane&&sectionPlane.distanceToPoint(point)<0)continue;
    const edgeDistance=ray.ray.origin.distanceTo(point),hit=ray.intersectObjects(children,true).find(h=>h.object.visible&&(!sectionPlane||sectionPlane.distanceToPoint(h.point)>=0));
    const worldPerPixel=camera.isOrthographicCamera?(camera.top-camera.bottom)/camera.zoom/rect.height:2*edgeDistance*Math.tan(camera.fov*Math.PI/360)/rect.height;
    if(hit&&hit.distance<edgeDistance-tolerance*worldPerPixel)continue;
    return c;
  }
  return null;
}
