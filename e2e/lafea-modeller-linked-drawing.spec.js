import {expect,test} from '@playwright/test';
import fs from 'node:fs/promises';

async function model(page,count=2,radius=20){
  return page.evaluate(async({count,radius})=>{
    const [{createDocument,createHistory,createEvaluator},{operations},{buildAssembly}]=await Promise.all([
      import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js')
    ]);
    const history=createHistory(createDocument([
      {id:'shell-section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},
      {id:'shell-path',op:'line-path',params:{length:800},inputs:[]},
      {id:'shell',op:'sweep-annulus',params:{},inputs:['shell-section','shell-path']}
    ],0),20),engine=createEvaluator(operations);
    for(let i=0;i<count;i++){
      const doc=history.current(),recipe=buildAssembly({kind:'cylinder-nozzle',host:'shell',prefix:'N'+i,station:.15+i*.17,azimuth:90*i,offset:-35,inclination:0,roll:0,radius,length:90,thickness:5,pad:'no'},doc.features,engine.evaluate(doc).values);
      history.apply(recipe.features.map(feature=>({type:'put',feature})));
    }
    return history.current();
  },{count,radius});
}
async function open(page,doc){
  await page.locator('#open').setInputFiles({name:'linked-model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
  await expect(page.locator('#drawing-slot svg[data-view]')).toHaveCount(2);
}
async function save(page){
  const pending=page.waitForEvent('download');
  await page.locator('#save').click();
  const download=await pending;
  return JSON.parse(await fs.readFile(await download.path(),'utf8'));
}
function params(doc,id){return doc.features.find(f=>f.id===id).params;}
for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
  test('linked drawing, property ownership and save at '+width+'x'+height,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/modeller.html');
    const initial=await model(page);
    await open(page,initial);
    // A. Correct linked dimension on the actual WRC SVG.
    await page.locator('#drawing-inputs-toggle').click();
    const diameter=page.locator('#drawing-dimensions [data-dimension="attachmentOutsideDiameter"]');
    await expect(diameter).toHaveValue('40');
    await page.locator('#drawing-slot [data-field="attachmentOutsideDiameter"]').first().dblclick();
    const box=page.locator('[data-role="sketch-editor"] input');
    await box.fill('50');await box.press('Enter');
    await expect(diameter).toHaveValue('50');
    let doc=await save(page);
    expect(params(doc,'N0-section').outerRadius).toBe(25);
    expect(params(doc,'N0-bore-tool').radius).toBe(20);
    expect(params(doc,'N1-bore-tool').radius).toBe(15);
    // B. Undo/redo restores all related dimensions.
    await page.locator('#undo').click();await expect(diameter).toHaveValue('40');
    await page.locator('#redo').click();await expect(diameter).toHaveValue('50');
    // C. US units are presentation only.
    await page.locator('#drawing-setup > summary').click();
    await page.locator('#drawing-units').selectOption('US');
    await diameter.fill('2');await diameter.press('Tab');
    doc=await save(page);
    expect(params(doc,'N0-section').outerRadius).toBeCloseTo(25.4,10);
    expect(params(doc,'N0-bore-tool').radius).toBeCloseTo(20.4,10);
    // D. Select peer and edit its station without changing the first.
    await page.locator('#drawing-chips button').filter({hasText:'N1-attachment'}).click();
    await page.locator('#drawing-units').selectOption('SI');
    const station=page.locator('#drawing-dimensions [data-dimension="attachmentStation"]');
    await station.fill('300');await station.press('Tab');
    doc=await save(page);
    expect(params(doc,'N1-bore-position').station).toBe(.375);
    expect(params(doc,'N0-bore-position').station).toBe(.15);
    // E. Delete the selected assembly, preserve host and surviving cut, undo and reopen.
    page.once('dialog',d=>d.accept());
    await page.locator('#drawing-remove').click();
    await expect(page.locator('#drawing-chips button')).toHaveCount(1);
    doc=await save(page);
    expect(doc.features.some(f=>f.id==='N1-opened-host')).toBe(false);
    expect(doc.features.find(f=>f.id==='N0-opened-host').inputs).toEqual(['shell','N0-bore-position']);
    await page.locator('#undo').click();
    await expect(page.locator('#drawing-chips button')).toHaveCount(2);
    const restored=await save(page);await open(page,restored);
    await expect(page.locator('#drawing-chips button')).toHaveCount(2);
  });
}
// Independent radial-bore volume through a cylindrical wall. Integrate along transverse y=r sin(theta).
function removedVolume(r){
  const R=100,t=10,n=20000,h=Math.PI/n;
  let sum=0;
  for(let i=0;i<=n;i++){
    const theta=-Math.PI/2+i*h,y=r*Math.sin(theta),c=Math.cos(theta);
    const radialWall=Math.sqrt(R*R-y*y)-Math.sqrt((R-t)*(R-t)-y*y);
    const integrand=2*r*r*c*c*radialWall;
    sum+=integrand*(i===0||i===n?1:i%2?4:2);
  }
  return sum*h/3;
}
for(const radius of [20,25,30]){
  test('native cumulative host volume and middle deletion, radius '+radius,async({page})=>{
    test.setTimeout(240000);
    await page.goto('/modeller.html');
    const doc=await model(page,5,radius);
    const result=await page.evaluate(async doc=>{
      const [{createEvaluator,transact},{operations},{kernelPlan},{createKernelClient},{removeAssemblyChanges}]=await Promise.all([
        import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js'),import('/src/app/modeller/assembly-links.js')
      ]);
      const engine=createEvaluator(operations);
      async function run(source){
        const evaluated=engine.evaluate(source),plan=kernelPlan(source,evaluated.values);
        const exact=await new Promise((resolve,reject)=>{
          const client=createKernelClient(r=>{client.destroy();resolve(r);},e=>{client.destroy();reject(Error(e));});
          client.submit({solids:plan,tolerance:.2,angularTolerance:.15,volumeTolerance:1e-5});
        });
        return {graph:[...evaluated.diagnostics],diagnostics:exact.diagnostics,volumes:Object.fromEntries(exact.results.map(([id,v])=>[id,v.volume]))};
      }
      return {full:await run(doc),removed:await run(transact(doc,removeAssemblyChanges(doc,'N2-attachment')))};
    },doc);
    const shellVolume=Math.PI*(100**2-90**2)*800,one=removedVolume(radius-5);
    for(const run of [result.full,result.removed]){expect(run.graph).toEqual([]);expect(run.diagnostics).toEqual([]);}
    for(let i=0;i<5;i++){
      const expected=shellVolume-(i+1)*one,actual=result.full.volumes['N'+i+'-opened-host'];
      expect(Math.abs(actual-expected)/expected).toBeLessThan(1e-4);
    }
    expect(result.removed.volumes['N2-opened-host']).toBeUndefined();
    expect(Math.abs(result.removed.volumes['N4-opened-host']-(shellVolume-4*one))/(shellVolume-4*one)).toBeLessThan(1e-4);
  });
}

for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
  test('live draft isolation, geometry copy and workspace modes '+width+'x'+height,async({page})=>{
    await page.setViewportSize({width,height});await page.goto('/modeller.html');await open(page,await model(page));
    await page.locator('#features button[data-feature="N0-section"]').click();
    await page.locator('#live-draft').check();
    const radius=page.locator('#model-field-outerRadius');await radius.fill('25');
    await expect(page.locator('#canvas')).toHaveAttribute('data-draft-bodies','1');
    await expect(page.locator('#draft-note')).toContainText('untrimmed analytic draft');
    let doc=await save(page);expect(params(doc,'N0-section').outerRadius).toBe(20);
    await radius.press('Escape');await expect(radius).toHaveValue('20');await expect(page.locator('#canvas')).toHaveAttribute('data-draft-bodies','0');
    await radius.fill('25');await page.locator('button[type="submit"]').click();
    doc=await save(page);expect(params(doc,'N0-section').outerRadius).toBe(25);expect(params(doc,'N0-bore-tool').radius).toBe(20);
    await page.locator('#workspace-layout').selectOption('three');await expect(page.locator('#vessel-drawing')).toBeHidden();
    await page.locator('#workspace-layout').selectOption('drawing');await expect(page.locator('#canvas')).toBeHidden();
    await page.locator('#workspace-layout').selectOption('split');await expect(page.locator('#canvas')).toBeVisible();
    await page.locator('#drawing-setup > summary').click();
    await page.getByText('Copy attachment geometry',{exact:true}).click();
    await page.locator('#drawing-copy-name').fill('COPY');await page.locator('#drawing-copy-station').fill('.8');await page.locator('#drawing-copy-angle').fill('270');
    await page.locator('#drawing-copy').click();await expect(page.locator('#drawing-chips button')).toHaveCount(3);
    doc=await save(page);expect(params(doc,'COPY-bore-tool').radius).toBe(20);expect(params(doc,'COPY-placed').azimuth).toBe(270);
    expect(doc.features.find(f=>f.id==='COPY-opened-host').inputs).toEqual(['N1-opened-host','COPY-bore-position']);
  });
}

test('graphical copy expands 2 to 5 to 10 attachments and preserves undo',async({page})=>{
 test.setTimeout(240000);await page.setViewportSize({width:1440,height:900});await page.goto('/modeller.html');await open(page,await model(page));await page.locator('#workspace-layout').selectOption('drawing');
 await page.locator('#unrolled-options > summary').click();
 const svg=page.locator('#drawing-unrolled svg[data-view="unrolled"]'),chips=page.locator('#drawing-chips button');
 for(let i=2;i<10;i++){
  await chips.filter({hasText:'N0-attachment'}).click();await page.getByLabel('Pick location for attachment copy',{exact:true}).check();
  const station=.1+.18*(i%5),azimuth=i<5?180:270;
  await svg.scrollIntoViewIfNeeded();const p=await svg.evaluate((s,{station,azimuth})=>{const v=s.viewBox.baseVal,m=s.getScreenCTM(),q=new DOMPoint(40+(v.width-56)*station,24+(v.height-46)*azimuth/360).matrixTransform(m);return {x:q.x,y:q.y,stationTol:2/((v.width-56)*Math.abs(m.a)),angleTol:720/((v.height-46)*Math.abs(m.d))};},{station,azimuth});
  await page.mouse.click(p.x,p.y);await expect(page.locator('#drawing-copy-station')).not.toHaveValue('');
  const pickedStation=Number(await page.locator('#drawing-copy-station').inputValue());expect(Math.abs(pickedStation-station)).toBeLessThan(p.stationTol);
  const pickedAngle=Number(await page.locator('#drawing-copy-angle').inputValue());expect(Math.abs(pickedAngle-azimuth)).toBeLessThan(p.angleTol);
  await page.locator('#drawing-copy-name').fill('P'+i);await page.locator('#drawing-copy').click();await expect(chips).toHaveCount(i+1);
  if(i===4||i===9){const started=performance.now();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});const d=await save(page);console.log('complex attachment layout '+JSON.stringify({attachments:i+1,features:d.features.length,waitAndSaveMs:performance.now()-started}));expect(d.features.filter(f=>f.op==='trim-exterior')).toHaveLength(i+1);expect(params(d,'P'+i+'-placed').station).toBeCloseTo(pickedStation,12);expect(params(d,'P'+i+'-bore-position').station).toBeCloseTo(pickedStation,12);}
 }
 await page.locator('#undo').click();await expect(chips).toHaveCount(9);await page.locator('#redo').click();await expect(chips).toHaveCount(10);
 const d=await save(page);expect(d.features.filter(f=>f.op==='trim-exterior')).toHaveLength(10);await open(page,d);await expect(chips).toHaveCount(10);
});
