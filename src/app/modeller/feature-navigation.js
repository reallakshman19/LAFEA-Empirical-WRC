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
export function featureConnections(index,id){
  const feature=index.byId.get(id);
  return feature?{inputs:[...new Set(feature.inputs)],usedBy:index.users.get(id)??[]}:null;
}
