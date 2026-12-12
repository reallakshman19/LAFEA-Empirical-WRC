import {openExchange} from './external-exchange.js';
import {modellerWrcCase} from './wrc-case-export.js';
import {CASE_SCHEMA,checkVessel,vesselFromFile} from '../wrc/vessel-model.js';

export const PROJECT_SCHEMA='local-stress-project/1';
export const PROJECT_MAX_BYTES=32*1024*1024;
const MAX_CASES=256;
const FORMAT='wrc537-return/1';
const bounds=[[0.0001,Infinity],[0.001,1],[0.00000001,0.1]];
export function validProjectSettings(values){
 return Array.isArray(values)&&values.length===bounds.length&&bounds.every(([min,max],i)=>{
  const value=values[i],n=Number(value);
  return typeof value==='string'&&value.length<=48&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
   &&Number.isFinite(n)&&n>=min&&n<=max;
 });
}

export function writeProject(model,settings,entries,selected){
 if(!validProjectSettings(settings))throw Error('Correct the geometry settings or use Save model (geometry and inputs only).');
 if(entries.length>MAX_CASES)throw Error('Too many WRC results for one project file. Save the editable model separately.');
 return {schema:PROJECT_SCHEMA,model,settings,wrc:{format:FORMAT,selected,cases:entries}};
}

export function readProject(text){
 const parsed=JSON.parse(text);
 if(parsed?.schema!==PROJECT_SCHEMA)return {model:openExchange(text)};
 if(text.length>PROJECT_MAX_BYTES)throw Error('Project exceeds the supported file size.');
 const model=openExchange(JSON.stringify(parsed.model));
 const settings=validProjectSettings(parsed.settings)?parsed.settings:null;
 const wrc=parsed.wrc;
 const eligible=wrc?.format===FORMAT&&Array.isArray(wrc.cases)&&wrc.cases.length<=MAX_CASES;
 return {model,settings,resultCases:eligible?wrc.cases:[],selected:eligible?wrc.selected:null,
   warning:!settings?'Saved geometry settings are invalid; kept the current settings and did not restore results.'
    :!eligible?'Saved WRC results could not be read; the editable model was opened.':''};
}

// Compare the calculated evidence, not JSON key order or display-only case titles embedded in input echo.
// Use the recomputed object for the view; no untrusted result fields reach the 3D or report renderers.
function agrees(expected,saved,path=[]){
 if(expected===null||typeof expected!=='object')return Object.is(expected,saved)||expected===saved;
 if(!saved||typeof saved!=='object'||Array.isArray(expected)!==Array.isArray(saved))return false;
 if(Array.isArray(expected))return expected.length===saved.length&&expected.every((value,i)=>agrees(value,saved[i],[...path,i]));
 const inputEcho=path.length===0||(path.length===3&&path[0]==='locations'&&path[2]==='result');
 const keys=o=>Object.keys(o).filter(k=>!inputEcho||k!=='input');
 const list=keys(expected);
 return list.length===keys(saved).length&&list.every(k=>Object.hasOwn(saved,k)&&agrees(expected[k],saved[k],[...path,k]));
}

export function restoreProjectWrc(project,plans,bases){
 const results=new Map(),byId=new Map(plans.map(p=>[p.id,p])),counts=new Map();
 for(const item of project.resultCases)if(typeof item?.id==='string')counts.set(item.id,(counts.get(item.id)??0)+1);
 let skipped=0;
 for(const item of project.resultCases){
  if(!item||counts.get(item.id)!==1||!byId.has(item.id)||!Number.isSafeInteger(item.revision)||
      item.revision<0||item.revision>project.model.revision){skipped++;continue;}
  const stale=reason=>{results.set(item.id,{revision:item.revision,reopenNote:reason});skipped++;};
  if(item.state==='stale'){stale('It was already out of date when the project was saved.');continue;}
  if(!project.settings||item.state!=='current'||!bases.has(item.id)||item.basis!==bases.get(item.id)){
   stale('Saved result does not match this geometry and case.');continue;
  }
  try{
   const vessel=vesselFromFile(modellerWrcCase({...byId.get(item.id),sourceRevision:item.revision},CASE_SCHEMA));
   // A JSON round trip matches the representation actually held in the project (including omitted undefined properties).
   const expected=JSON.parse(JSON.stringify(checkVessel(vessel).rows[0].batch.cases[0].result));
   if(!expected.ok||!agrees(expected,item.result)){stale('Saved values no longer match the WRC calculation.');continue;}
   results.set(item.id,{revision:item.revision,result:expected,recovered:true});
  }catch{stale('The saved WRC case could not be checked with this calculator.');}
 }
 return {results,skipped,selected:results.get(project.selected)?.result?project.selected:
   [...results].find(([,entry])=>entry.result)?.[0]??null};
}
