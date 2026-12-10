/** One editable text buffer and one committed load-case list. Inspection never discards a draft. */
export function createCaseDraft(){
 let rendered=null;
 const format=cases=>JSON.stringify(cases,null,2);
 const dirty=raw=>rendered!==null&&raw!==rendered;
 const parse=raw=>{const edited=JSON.parse(raw);if(!Array.isArray(edited))throw Error('Load cases must be a list');return edited;};
 function commit(workspace,raw){
  workspace.cases=parse(raw);delete workspace.caseDraftText;rendered=raw;
 }
 return {
  dirty,commit,
  render(cases,raw){if(dirty(raw))return raw;rendered=format(cases);return rendered;},
  restore(workspace){rendered=format(workspace.cases);const raw=workspace.caseDraftText;delete workspace.caseDraftText;return typeof raw==='string'?raw:rendered;},
  archive(workspace,raw){
   try{commit(workspace,raw);return {workspace,warning:null};}
   catch(error){return {workspace:{...workspace,caseDraftText:raw},warning:'Unapplied case text saved with the last valid load cases: '+error.message};}
  }
 };
}
