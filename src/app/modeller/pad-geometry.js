/** Annular footprint, independent of host wall thickness. */
export function padSpec(radius,outer,thickness){
  if(![radius,outer,thickness].every(Number.isFinite)||radius<=0||outer<=radius||thickness<=0)throw Error('Pad outer radius must exceed attachment radius and pad thickness must be positive');
  return {outerRadius:outer,thickness:outer-radius,bandThickness:thickness};
}
