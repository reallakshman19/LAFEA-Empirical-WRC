import {nativeShellAnalysisRecords} from './native-shell-analysis-records.js';
import {createCanonicalLocalShellModel} from '../../core/local-shell/canonical-model.js';
import {MODEL_SCHEMA,FORMULATION,CANONICAL_UNITS,RESULT_REQUEST,BASE_LIMITATIONS} from '../../core/local-shell/constants.js';
import {qualificationProfile} from '../lafea/nozzle-shell.js';
export function prepareNativeShellAnalysis(bundle,review,intent){
 const {evidence,...records}=nativeShellAnalysisRecords(bundle,review,intent);
 const model=createCanonicalLocalShellModel({schema:MODEL_SCHEMA,modelIdentity:'native-shell:'+bundle.bodyId,modelVersion:'1',sourceAncestry:['local-stress-shell-mesh-handoff/1','revision:'+bundle.sourceRevision],units:{...CANONICAL_UNITS},formulation:FORMULATION,...records,resultRequests:{...RESULT_REQUEST,stressSurfaces:[...RESULT_REQUEST.stressSurfaces]},qualificationProfile:qualificationProfile(),limitations:[...BASE_LIMITATIONS]});
 return {model,evidence};
}
