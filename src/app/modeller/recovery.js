import {restoreDocument} from './document.js';
export const recoveryKey='lafea.local-stress.recovery.v1';
export function encodeRecovery(document){
  return JSON.stringify({schema:'local-stress-recovery/1',document});
}
export function decodeRecovery(raw){
  if(raw===null)return null;
  const parsed=JSON.parse(raw);
  if(parsed.schema!=='local-stress-recovery/1')throw Error('Unsupported recovery record');
  return restoreDocument(JSON.stringify(parsed.document));
}
/** Explicitly use tab-scoped storage; never overwrite a corrupt record silently. */
export function loadRecovery(storage){
  return decodeRecovery(storage.getItem(recoveryKey));
}
export function saveRecovery(storage,document){
  storage.setItem(recoveryKey,encodeRecovery(document));
}
export function clearRecovery(storage){storage.removeItem(recoveryKey);}
