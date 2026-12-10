export function roundedRectangle(p){
 const {width:w,height:h,radius:r,depth}=p;
 if(![w,h,r,depth].every(Number.isFinite)||Math.min(w,h,r,depth)<=0||2*r>=Math.min(w,h))throw Error('Positive dimensions; radius must be less than half each side');
 const d=r/Math.SQRT2,P=(x,y)=>[x,y,0],a=P(r,0),b=P(w-r,0),c=P(w,r),e=P(w,h-r),g=P(w-r,h),i=P(r,h),j=P(0,h-r),k=P(0,r);
 return {segments:[{a,b},{a:b,m:P(w-r+d,r-d),b:c},{a:c,b:e},{a:e,m:P(w-r+d,h-r+d),b:g},{a:g,b:i},{a:i,m:P(r-d,h-r+d),b:j},{a:j,b:k},{a:k,m:P(r-d,r-d),b:a}],depth,volume:(w*h-(4-Math.PI)*r*r)*depth};
}
