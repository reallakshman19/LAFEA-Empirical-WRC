const PREFIX='lafea-modeller-case:';
const packetShape=packet=>Boolean(packet?.schema&&(packet.case||
  packet.schema==='lafea-emp-app/vessel/v1'&&Array.isArray(packet.vessel?.attachments)&&packet.vessel.attachments.length));
const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{16,80}$/u.test(id);
export function leaveModellerCase(storage,id,packet){
  if(!valid(id)||!packetShape(packet))throw Error('Invalid modeller case transfer');
  const key=PREFIX+id;
  if(storage.getItem(key)!==null)throw Error('Case transfer identity already exists');
  storage.setItem(key,JSON.stringify(packet));
  return './index.html?modellerCase='+encodeURIComponent(id)+'#EMPIRICAL';
}
export function takeModellerCase(storage,search){
  const id=new URLSearchParams(search).get('modellerCase');
  if(id===null)return null;
  if(!valid(id))throw Error('Invalid modeller transfer identity');
  const key=PREFIX+id,raw=storage.getItem(key);
  if(raw===null)throw Error('This modeller case is unavailable or already opened');
  const packet=JSON.parse(raw);
  if(!packetShape(packet))throw Error('Invalid stored modeller case');
  storage.removeItem(key);
  return packet;
}
export function cancelModellerCase(storage,id){if(valid(id))storage.removeItem(PREFIX+id);}
