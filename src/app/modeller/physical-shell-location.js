/** One physical coordinate contract for developed-shell editing and probing.
 * Diagram padding is not a physical location. Angles wrap at the cut seam. */
export function shellLocation(x,angle,length){
 if(![x,angle,length].every(Number.isFinite)||length<=0)throw Error('Finite shell position and positive physical length required.');
 if(x<0||x>length)throw Error('Choose a location within the actual host length.');
 return {x,angle:((angle%360)+360)%360,station:x/length};
}
export function physicalPlotLocation(layout,px,py,length){
 if(!layout?.ok||!layout.lengthOk||![px,py,layout.x0,layout.y0,layout.plotW,layout.plotH,layout.s,layout.sy].every(Number.isFinite)||layout.s<=0||layout.sy<=0||layout.plotW<=0||layout.plotH<=0)throw Error('Current physical shell layout unavailable.');
 if(px<layout.x0||px>layout.x0+layout.plotW||py<layout.y0||py>layout.y0+layout.plotH)throw Error('Choose a point inside the shell drawing.');
 return shellLocation((px-layout.x0)/layout.s,(py-layout.y0)/layout.sy,length);
}
