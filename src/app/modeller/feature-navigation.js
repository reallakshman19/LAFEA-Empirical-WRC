/** Source-graph navigation only. Selection/filtering never changes engineering state. */
export function featureIndex(features){
  const byId=new Map(features.map(f=>[f.id,f])),users=new Map(features.map(f=>[f.id,[]]));
  for(const f of features)for(const id of new Set(f.inputs))users.get(id)?.push(f.id);
  return {byId,users};
}
export function filterFeatures(features,query,labels){
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return features.filter(f=>{const hay=(f.id+' '+f.op+' '+(labels[f.op]??'')).toLowerCase();return words.every(w=>hay.includes(w));});
}
export function featurePage(features,page,size){
  if(!Number.isSafeInteger(size)||size<1)throw Error('Feature page size must be a positive integer');
  const pages=Math.max(1,Math.ceil(features.length/size)),current=Math.max(0,Math.min(Number.isSafeInteger(page)?page:0,pages-1));
  return {items:features.slice(current*size,(current+1)*size),page:current,pages,total:features.length};
}
/** Explicit, undoable deletion closure. Never delete unrelated source operands. */
export function branchRemoval(index,root){
  if(!index.byId.has(root))throw Error('Selected feature does not exist');
  const queue=[root],seen=new Set(queue);
  for(let cursor=0;cursor<queue.length;cursor++)for(const id of index.users.get(queue[cursor])??[]){
    if(!seen.has(id)){seen.add(id);queue.push(id);}
  }
  return queue.map(id=>({type:'remove',id}));
}
export function featureConnections(index,id){
  const feature=index.byId.get(id);
  return feature?{inputs:[...new Set(feature.inputs)],usedBy:index.users.get(id)??[]}:null;
}
