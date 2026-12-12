/** A revision counter is not a document identity. Only explicit current-source copies. */
export function assertLinkedSnapshot(snapshot,review){
 if(!review?.currentSource||review.currentRevision!==snapshot?.revision||typeof review.sourceBinding!=='string'||!review.sourceBinding.length)throw Error('Current audited engineering source required');
 const serialized=snapshot.source?JSON.stringify(snapshot.source):null;
 const binding=serialized??snapshot.sourceBinding;
 if(snapshot.source&&snapshot.source.revision!==snapshot.revision)throw Error('Engineering source revision differs from snapshot');
 if(snapshot.sourceBinding!=null&&serialized!==null&&snapshot.sourceBinding!==serialized)throw Error('Engineering snapshot source binding differs from its document');
 if(typeof binding!=='string'||binding!==review.sourceBinding)throw Error('Engineering snapshot belongs to a different source document');
}
