export function classifyClash(overlapMm3,distanceMm,{volumeToleranceMm3,clearanceMm,contactToleranceMm}){
  if(![overlapMm3,distanceMm,volumeToleranceMm3,clearanceMm,contactToleranceMm].every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid native clash measurements or advisory limits.');
  if(overlapMm3>volumeToleranceMm3)return 'interference';
  if(overlapMm3>0)return 'below-volume-tolerance';
  if(distanceMm<=contactToleranceMm)return 'contact';
  if(distanceMm<clearanceMm)return 'clearance-warning';
  return 'separated';
}
