/** One editable text buffer and one committed load-case list. Inspection never discards a draft. */
export function createCaseDraft(){
 let rendered=null,reconcileWarning=null;
 const format=cases=>JSON.stringify(cases,null,2);
 const dirty=raw=>rendered!==null&&raw!==rendered;
 const parse=raw=>{const edited=JSON.parse(raw);if(!Array.isArray(edited))throw Error('Load cases must be a list');return edited;};
 function commit(workspace,raw){
  workspace.cases=parse(raw);delete workspace.caseDraftText;delete workspace.caseDraftWarning;rendered=raw;reconcileWarning=null;
 }
 return {
  dirty,commit,warning:()=>reconcileWarning,
  prepareRemesh(workspace,raw){
   if(!dirty(raw))return {raw,warning:null};
   if(reconcileWarning)return {raw,warning:reconcileWarning};
   try{commit(workspace,raw);return {raw,warning:null};}
   catch(error){return {raw,warning:'Incomplete case draft retained; its boundary references may require reconciliation after remesh: '+error.message};}
  },
  afterRemesh(workspace,raw,original){
   if(raw!==original.raw||original.warning){rendered=format(workspace.cases);reconcileWarning='Unapplied case text retained; review boundary identities against the remeshed geometry before applying.';return {text:raw,warning:reconcileWarning};}
   rendered=format(workspace.cases);reconcileWarning=null;return {text:rendered,warning:null};
  },
  render(cases,raw){if(dirty(raw))return raw;rendered=format(cases);return rendered;},
  restore(workspace){rendered=format(workspace.cases);const raw=workspace.caseDraftText;reconcileWarning=typeof workspace.caseDraftWarning==='string'?workspace.caseDraftWarning:null;delete workspace.caseDraftText;delete workspace.caseDraftWarning;return typeof raw==='string'?raw:rendered;},
  archive(workspace,raw){
   if(reconcileWarning&&dirty(raw))return {workspace:{...workspace,caseDraftText:raw,caseDraftWarning:reconcileWarning},warning:reconcileWarning};
   try{commit(workspace,raw);return {workspace,warning:null};}
   catch(error){return {workspace:{...workspace,caseDraftText:raw},warning:'Unapplied case text saved with the last valid load cases: '+error.message};}
  }
 };
}
