/** Explicit planar straight-sided profile in mm. Closing edge is implicit; no hidden dimensions. */
export function polygonProfile(raw){
  let points;
  try{points=JSON.parse(raw);}catch{throw Error('Enter a JSON array of [x,y] points in mm');}
  if(!Array.isArray(points)||points.length<3||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw Error('Profile needs at least three finite XY vertices');
  const n=points.length,orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const within=(a,b,p)=>p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1]);
  const intersects=(a,b,c,d)=>{const abC=orient(a,b,c),abD=orient(a,b,d),cdA=orient(c,d,a),cdB=orient(c,d,b);return (abC*abD<0&&cdA*cdB<0)||(abC===0&&within(a,b,c))||(abD===0&&within(a,b,d))||(cdA===0&&within(c,d,a))||(cdB===0&&within(c,d,b));};
  let twice=0;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n];
    if(a[0]===b[0]&&a[1]===b[1])throw Error('Profile contains a zero-length side');
    if(orient(a,b,c)===0&&(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>0)throw Error('Profile has overlapping adjacent sides');
    twice+=a[0]*b[1]-b[0]*a[1];
    for(let j=i+2;j<n;j++){if(i===0&&j===n-1)continue;if(intersects(a,b,points[j],points[(j+1)%n]))throw Error('Profile boundary intersects itself');}
  }
  if(!Number.isFinite(twice)||twice===0)throw Error('Profile area must be positive');
  if(twice<0)points=points.slice().reverse();
  return {points,area:Math.abs(twice)/2};
}

export function revolutionProfile(profile,angle){
  if(!Number.isFinite(angle)||angle<=0||angle>360)throw Error('Revolution angle must be in (0,360] degrees');
  if(profile.points.some(p=>p[0]<0))throw Error('Profile must lie on the nonnegative radial X side of the Y axis');
  let moment=0;
  for(let i=0;i<profile.points.length;i++){const a=profile.points[i],b=profile.points[(i+1)%profile.points.length];moment+=(a[0]+b[0])*(a[0]*b[1]-b[0]*a[1]);}
  const volume=Math.abs(moment)/6*angle*Math.PI/180;
  if(!Number.isFinite(volume)||volume<=0)throw Error('Invalid revolution volume');
  return {points:profile.points,angle,volume};
}
