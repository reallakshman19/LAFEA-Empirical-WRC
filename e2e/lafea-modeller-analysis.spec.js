import {returnWrcCase} from './helpers/wrc-roundtrip.js';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const feature=(id,op,params={},inputs=[])=>({id,op,params,inputs});
const settings={patchFactor:2.5,patchDivisions:16,rings:10,ringGrading:1.7,plugRings:3,loadRing:1,plugFactor:4,outerGrowth:1.35,maxOuterElement:400,elasticModulus:200000,poissonRatio:.3,preconditioner:'IC0'};
const screen={designPressure:0,corrosionAllowance:0,pressureStressMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'not-applicable',Kn:1,Kb:1};
function model(outer,thickness,length,station,radius,loads,withFe){
  const features=[
    feature('section','annulus',{outerRadius:outer,thickness}),feature('path','line-path',{length}),
    feature('host','sweep-annulus',{},['section','path']),feature('body','solid-cylinder',{radius,length:200}),
    feature('placed','place-on-surface',{station,azimuth:0,offset:-25,inclination:0,roll:0},['body','host']),
    feature('trim','trim-exterior',{},['placed','host']),feature('weld','weld-interface',{intent:'external',weldType:'fillet',size:4,tolerance:.001},['trim','host']),
    feature('load','local-load',{frame:'attachment',forceUnit:'N',momentUnit:'N·mm',Fx:loads.Vl,Fy:-loads.Vc,Fz:loads.P,Mx:-loads.Mc,My:-loads.Ml,Mz:-loads.Mt,rx:0,ry:0,rz:0},['weld']),
    feature('screen','wrc-screen',screen,['load'])
  ];
  if(withFe)features.push(feature('fe','legacy-fe',settings,['screen']));
  return {schema:'local-stress/1',revision:0,features};
}
async function open(page,data){
  await page.locator('#open').setInputFiles({name:'local-model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
}
test('actual modeller WRC oracle, pressure edit and load-only geometry reuse',async({page})=>{
  await page.goto('/modeller.html');
  await open(page,model(110,20,300,80/300,17.714285714285715,{P:-1000,Vc:250,Vl:-400,Mc:500000,Ml:-600000,Mt:700000},false));
  const {result}=await returnWrcCase(page,'screen');
  await page.getByRole('tab',{name:'Model',exact:true}).click();
  expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(72.673,2);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  const originalStatus=await page.locator('#kernel-status').textContent();
  await page.getByRole('button',{name:'screen — WRC 537 screening'}).click();
  await page.getByLabel('Design pressure (MPa)',{exact:true}).fill('1');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(result).toHaveAttribute('data-state','stale');
  await returnWrcCase(page,'screen');
  expect(Number(await result.getAttribute('data-stress'))).not.toBeCloseTo(72.673,2);
  expect(await page.locator('#kernel-status').textContent()).toBe(originalStatus);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await returnWrcCase(page,'screen');
  expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(72.673,2);
});
test('existing real shell FE worker from modeller; explicit run, result and revision invalidation',async({page})=>{
  test.setTimeout(240000);
  await page.goto('/modeller.html');
  await open(page,model(922,19,6000,.5,161.925,{P:10000,Vc:0,Vl:0,Mc:0,Ml:0,Mt:0},true));
  const result=page.locator('[data-legacy-fe="fe"]');
  await expect(result).toHaveAttribute('data-state','ready');
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 if(!await page.getByText('Advanced shell FE tools',{exact:true}).evaluate(e=>e.parentElement.open))await page.getByText('Advanced shell FE tools',{exact:true}).click();
 await page.getByRole('button',{name:'Run shell FE: fe'}).click();
  await expect(result).toHaveAttribute('data-state','solved',{timeout:200000});
  // Frozen legacy solver benchmark, 1% tolerance (existing wrc-nozzle-fe-check).
  const actual=Number(await result.getAttribute('data-stress'));
  expect(Math.abs(actual-21.58)/21.58).toBeLessThan(.01);
  expect(JSON.parse(await result.getAttribute('data-mesh')).dofs).toBeGreaterThan(0);
  console.log('modeller FE radial load '+actual+' MPa, mesh '+await result.getAttribute('data-mesh'));
  await page.getByRole('tab',{name:'Model',exact:true}).click();await page.getByRole('button',{name:'load — Local load case'}).click();
  await page.getByLabel('Fz',{exact:true}).fill('20000');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(result).toHaveAttribute('data-state','ready');
  expect(await result.getAttribute('data-stress')).toBeNull();
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 if(!await page.getByText('Advanced shell FE tools',{exact:true}).evaluate(e=>e.parentElement.open))await page.getByText('Advanced shell FE tools',{exact:true}).click();
 await page.getByRole('button',{name:'Run shell FE: fe'}).click();
  await page.getByRole('button',{name:'Cancel shell FE: fe'}).click();
  await expect(result).toHaveAttribute('data-state','cancelled');
});

test('physical extrados shell preparation exports intact host and paired offset nodes',async({page})=>{
  await page.goto('/modeller.html');
  const data=model(100,10,500,.5,10,{P:0,Vc:0,Vl:10000,Mc:0,Ml:0,Mt:0},false);
  data.features=data.features.filter(f=>!['body','path','screen'].includes(f.id));
  data.features.push(feature('path','arc-path',{radius:300,angle:90}),
    feature('tube-section','annulus',{outerRadius:10,thickness:2}),
    feature('tube-path','line-path',{length:70}),
    feature('body','sweep-annulus',{},['tube-section','tube-path']),
    feature('physical','physical-shell',{patchRadius:30,sectors:24,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:1,boundary:'fixed',thrustBasis:'not-applicable'},['load']));
  await open(page,data);
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
  const row=page.locator('[data-physical-shell="physical"]');
  await expect(row).toHaveAttribute('data-state','not-built');
  const downloadPromise=page.waitForEvent('download');
  await page.getByText('Advanced shell FE tools',{exact:true}).click();
  await page.getByRole('button',{name:'Prepare and download shell mesh: physical'}).click();
  const download=await downloadPromise;
  const mesh=JSON.parse(await readFile(await download.path(),'utf8'));
  await expect(row).toHaveAttribute('data-state','prepared');
  expect(mesh.interfacePairs).toHaveLength(24);
  expect(mesh.nodes.some(n=>n.nodeId==='HC')).toBe(true);
  expect(mesh.structuralConnectivity).toBe('not-coupled');
  expect(Number.isSafeInteger(mesh.sourceRevision)).toBe(true);expect(mesh.sourceIds.nativeHost).toBeTruthy();expect(mesh.sourceIds.tube).toBeTruthy();expect(mesh.engineering.materialBasis).toContain('Explicit analysis elastic constants');
  expect(mesh.pressure.applied).toBe(false);
  expect(mesh.sourceIds.host).toBe('host');
  for(const n of mesh.nodes.filter(n=>n.sourceReference==='host')){
    expect(Math.hypot(Math.hypot(n.position[0],n.position[1])-300,n.position[2])).toBeCloseTo(95,6);
    expect(Math.hypot(n.position[0],n.position[1])).toBeGreaterThan(300);
  }
  console.log('physical extrados exported '+mesh.nodes.length+' nodes, '+mesh.elements.length+' triangles, '+mesh.interfacePairs.length+' offset pairs');
});

test('actual extrados mechanical shell worker returns equilibrium evidence',async({page})=>{
  test.setTimeout(180000);
  await page.goto('/modeller.html');
  const data=model(100,10,500,.5,10,{P:0,Vc:0,Vl:1000,Mc:0,Ml:0,Mt:0},false);
  data.features=data.features.filter(f=>!['body','path','screen'].includes(f.id));
  data.features.push(feature('path','arc-path',{radius:300,angle:90}),
    feature('tube-section','annulus',{outerRadius:10,thickness:2}),feature('tube-path','line-path',{length:70}),
    feature('body','sweep-annulus',{},['tube-section','tube-path']),
    feature('physical','physical-shell',{patchRadius:30,sectors:12,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:0,boundary:'fixed',thrustBasis:'not-applicable'},['load']));
  await open(page,data);
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
  const row=page.locator('[data-physical-shell="physical"]');
  await page.getByText('Advanced shell FE tools',{exact:true}).click();
  await page.getByRole('button',{name:'Run mechanical shell FE',exact:true}).click();
  await expect(row).toHaveAttribute('data-solve-state','solved',{timeout:120000});
  const r=JSON.parse(await row.getAttribute('data-solve-result'));
  expect(r.maximum.vonMises).toBeGreaterThan(0);
  expect(r.reducedDofs).toBeLessThan(r.fullDofs);
  expect(Math.hypot(...r.forceResidual)).toBeLessThan(.5);
  expect(Math.hypot(...r.momentResidual)).toBeLessThan(1);
  expect(Math.abs(r.energyResidual)).toBeLessThan(1e-5*Math.max(1,r.strainEnergy));
  expect(r.pressureApplied).toBe(false);
  console.log('physical mechanical shell evidence '+JSON.stringify(r));
});

test('24 source-to-existing-shell-preparation transfer cases including unsupported geometry',async ({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');
  const rows=await page.evaluate(async()=>{
    const [{createDocument,createEvaluator},{operations},{buildAssembly},{physicalShellPlans,buildPhysicalShell}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js'),import('/src/app/modeller/physical-shell-plan.js')]);
    const F=(id,op,params={},inputs=[])=>({id,op,params,inputs}),base=[F('section','annulus',{outerRadius:100,thickness:10}),F('line','line-path',{length:500}),F('arc','arc-path',{radius:300,angle:90}),F('pipe','sweep-annulus',{},['section','line']),F('elbow','sweep-annulus',{},['section','arc']),F('sphere','sphere-shell',{outerRadius:200,thickness:10})],out=[];
    for(const [kind,host,supported] of [['pipe-trunnion','pipe',true],['elbow-trunnion','elbow',true],['sphere-nozzle','sphere',false],['shell-lug','pipe',false]]){
      const engine=createEvaluator(operations),a=buildAssembly({kind,host,prefix:kind,station:.5,azimuth:0,offset:-25,inclination:0,roll:0,radius:10,length:70,thickness:2,section:'hollow',points:'[[-10,0],[10,0],[10,70],[-10,70]]',plateThickness:4,hole:'no'},base,engine.evaluate(createDocument(base,0)).values),w=F('weld','weld-interface',{intent:a.intent,weldType:'fillet',size:4,tolerance:.001},[a.attachment,a.host]);
      for(let i=0;i<6;i++){
        const keys=['Fx','Fy','Fz','Mx','My','Mz'],p={frame:'attachment',forceUnit:'N',momentUnit:'N·mm',rx:0,ry:0,rz:0};keys.forEach((k,j)=>p[k]=i===j?1000:0);
        const features=[...base,...a.features,w,F('load','local-load',p,['weld']),F('physical','physical-shell',{patchRadius:30,sectors:12,hostRings:3,tubeRings:3,hostE:200000,hostNu:.3,tubeE:190000,tubeNu:.29,pressure:0,boundary:'fixed',thrustBasis:'not-applicable'},['load'])],doc=createDocument(features,i+1),e=engine.evaluate(doc),plan=physicalShellPlans(doc,e.values)[0];
        try{const mesh=buildPhysicalShell(plan);const force=mesh.freeEndForces.reduce((s,f)=>s.map((v,j)=>v+f.force[j]),[0,0,0]),wanted=['Fx','Fy','Fz'].map(k=>plan.load.global[k]);out.push({kind,i,supported,prepared:true,force,wanted,revision:mesh.sourceRevision,sourceIds:mesh.sourceIds,pressure:mesh.pressure.applied});}
        catch(error){out.push({kind,i,supported,prepared:false,reason:error.message});}
      }
    }
    return out;
  });
  expect(rows).toHaveLength(24);for(const r of rows){expect(r.prepared,r.kind+' '+r.i).toBe(r.supported);if(r.prepared){expect(r.revision).toBe(r.i+1);expect(r.sourceIds.load).toBe('load');expect(r.pressure).toBe(false);for(let j=0;j<3;j++)expect(r.force[j]).toBeCloseTo(r.wanted[j],7);}else expect(r.reason).toContain('Preparation supports');}
  console.log('24 existing adapter transfer cases: 12 supported preparations and 12 explicit unsupported outcomes');
});
