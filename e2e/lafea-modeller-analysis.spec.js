import {test,expect} from '@playwright/test';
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
  const result=page.locator('[data-wrc-screen="screen"]');
  await expect(result).toHaveAttribute('data-state','calculated');
  expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(72.673,2);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
  const originalStatus=await page.locator('#kernel-status').textContent();
  await page.getByRole('button',{name:'screen — WRC 537 screening'}).click();
  await page.getByLabel('Design pressure (MPa)',{exact:true}).fill('1');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(result).toHaveAttribute('data-state','calculated');
  expect(Number(await result.getAttribute('data-stress'))).not.toBeCloseTo(72.673,2);
  expect(await page.locator('#kernel-status').textContent()).toBe(originalStatus);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(result).toHaveAttribute('data-state','calculated');
  expect(Number(await result.getAttribute('data-stress'))).toBeCloseTo(72.673,2);
});
test('existing real shell FE worker from modeller; explicit run, result and revision invalidation',async({page})=>{
  test.setTimeout(240000);
  await page.goto('/modeller.html');
  await open(page,model(922,19,6000,.5,161.925,{P:10000,Vc:0,Vl:0,Mc:0,Ml:0,Mt:0},true));
  const result=page.locator('[data-legacy-fe="fe"]');
  await expect(result).toHaveAttribute('data-state','ready');
  await result.getByRole('button',{name:'Run shell FE: fe'}).click();
  await expect(result).toHaveAttribute('data-state','solved',{timeout:200000});
  // Frozen legacy solver benchmark, 1% tolerance (existing wrc-nozzle-fe-check).
  const actual=Number(await result.getAttribute('data-stress'));
  expect(Math.abs(actual-21.58)/21.58).toBeLessThan(.01);
  expect(JSON.parse(await result.getAttribute('data-mesh')).dofs).toBeGreaterThan(0);
  console.log('modeller FE radial load '+actual+' MPa, mesh '+await result.getAttribute('data-mesh'));
  await page.getByRole('button',{name:'load — Local load case'}).click();
  await page.getByLabel('Fz',{exact:true}).fill('20000');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(result).toHaveAttribute('data-state','ready');
  expect(await result.getAttribute('data-stress')).toBeNull();
  await result.getByRole('button',{name:'Run shell FE: fe'}).click();
  await result.getByRole('button',{name:'Cancel shell FE: fe'}).click();
  await expect(result).toHaveAttribute('data-state','cancelled');
});
