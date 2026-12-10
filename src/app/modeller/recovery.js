import {restoreDocument} from './document.js';
export const recoveryKey='lafea.local-stress.recovery.v1';
const preferenceKey=recoveryKey+'.enabled';
export function recoveryPreference(storage,fallback){const value=storage.getItem(preferenceKey);return value===null?fallback:value==='true';}
export function setRecoveryPreference(storage,enabled){storage.setItem(preferenceKey,String(enabled));}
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
