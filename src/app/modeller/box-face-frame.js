/** Associative roles are tied to primitive dimensions, never session face hashes. */
export function boxFaceFrame(host,role,u,v,offset){
  if(host?.op!=='solid-box'||![u,v,offset].every(Number.isFinite))throw Error('Select a primitive box and explicit face offsets');
  const {x,y,z}=host.params;
  const frames={
    'x-':{origin:[0,y/2,z/2],x:[0,-1,0],y:[0,0,1],z:[-1,0,0]},
    'x+':{origin:[x,y/2,z/2],x:[0,1,0],y:[0,0,1],z:[1,0,0]},
    'y-':{origin:[x/2,0,z/2],x:[1,0,0],y:[0,0,1],z:[0,-1,0]},
    'y+':{origin:[x/2,y,z/2],x:[-1,0,0],y:[0,0,1],z:[0,1,0]},
    'z-':{origin:[x/2,y/2,0],x:[1,0,0],y:[0,-1,0],z:[0,0,-1]},
    'z+':{origin:[x/2,y/2,z],x:[1,0,0],y:[0,1,0],z:[0,0,1]}
  };
  const f=frames[role];if(!f)throw Error('Select a semantic box face');
  return {...f,origin:f.origin.map((p,i)=>p+u*f.x[i]+v*f.y[i]+offset*f.z[i])};
}

export function boxRoleFromPlane(host,plane,tolerance){
  if(host?.op!=='solid-box'||!plane||!Array.isArray(plane.origin)||!Array.isArray(plane.normal)||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Select a current native planar face of a primitive box');
  const {x,y,z}=host.params,dim=[x,y,z],matches=[];
  for(let i=0;i<3;i++)if(Math.abs(Math.abs(plane.normal[i])-1)<=1e-8){
    for(const [side,value] of [['-',0],['+',dim[i]]])if(Math.abs(plane.origin[i]-value)<=tolerance)matches.push('xyz'[i]+side);
  }
  if(matches.length!==1)throw Error('Ambiguous face role; inspect current box and tolerance');
  return matches[0];
}
