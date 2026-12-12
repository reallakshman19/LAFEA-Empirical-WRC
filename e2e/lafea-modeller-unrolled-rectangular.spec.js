import {expect,test} from '@playwright/test';
import fs from 'node:fs/promises';
async function model(page,rect=false){
  return page.evaluate(async rect=>{
    const [{createDocument,createHistory,createEvaluator},{operations},{buildAssembly}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js')]);
    const engine=createEvaluator(operations),history=createHistory(createDocument([
      {id:'section',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'path',op:'line-path',params:{length:800},inputs:[]},{id:'shell',op:'sweep-annulus',params:{},inputs:['section','path']}
    ],0),40);
    for(let i=0;i<2;i++){
      const doc=history.current(),recipe=buildAssembly({kind:rect&&i===0?'rectangular-attachment':'cylinder-nozzle',host:'shell',prefix:'N'+i,station:.25+i*.3,azimuth:45+i*90,offset:-35,inclination:0,roll:0,radius:20,length:90,thickness:5,along:40,around:20,height:90,pad:'no'},doc.features,engine.evaluate(doc).values);
      history.apply([...recipe.features,...(recipe.updates??[])].map(feature=>({type:'put',feature})));
    }
    return history.current();
  },rect);
}
async function open(page,doc){await page.locator('#open').setInputFiles({name:'layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});await expect(page.locator('#drawing-unrolled [data-move]')).toHaveCount(2);}
async function save(page){const d=page.waitForEvent('download');await page.locator('#save').click();return JSON.parse(await fs.readFile(await (await d).path(),'utf8'));}
const p=(doc,id)=>doc.features.find(f=>f.id===id).params;
for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
  test('unrolled atomic move, cancellation and linked rectangular edit '+width+'x'+height,async({page})=>{
    await page.setViewportSize({width,height});await page.goto('/modeller.html');await open(page,await model(page,true));
    await page.locator('#unrolled-panel > summary').click();await page.locator('#unrolled-options > summary').click();
    const h=page.locator('#drawing-unrolled [data-move="1"] .vunroll__hit');await h.scrollIntoViewIfNeeded();const box=await h.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.locator('#drawing-snap').uncheck();await h.scrollIntoViewIfNeeded();
    const start=await h.boundingBox(),sx=start.x+start.width/2,sy=start.y+start.height/2;
    await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+15,sy+12,{steps:4});await page.mouse.up();
    let doc=await save(page);expect(p(doc,'N1-placed').station).toBeGreaterThan(.55);expect(p(doc,'N1-placed').azimuth).toBeGreaterThan(135);expect(p(doc,'N1-bore-position').station).toBe(p(doc,'N1-placed').station);expect(p(doc,'N1-bore-position').azimuth).toBe(p(doc,'N1-placed').azimuth);
    await page.locator('#undo').click();doc=await save(page);expect(p(doc,'N1-placed').station).toBe(.55);expect(p(doc,'N1-placed').azimuth).toBe(135);
    await h.scrollIntoViewIfNeeded();const b=await h.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+12,b.y+b.height/2+10,{steps:4});await page.keyboard.press('Escape');await page.mouse.up();
    doc=await save(page);expect(p(doc,'N1-placed').station).toBe(.55);expect(p(doc,'N1-placed').azimuth).toBe(135);
    const handle=page.locator('#drawing-unrolled [data-move="1"]');await handle.focus();await page.keyboard.press('ArrowRight');doc=await save(page);expect(p(doc,'N1-placed').station).toBeGreaterThan(.55);
    await page.locator('#drawing-chips button').filter({hasText:'N0-attachment'}).click();await page.locator('#drawing-inputs-toggle').click();const length=page.locator('[data-dimension="attachmentLength"]');await expect(length).toHaveValue('40');await length.fill('50');await length.press('Tab');
    const inclination=page.locator('[data-dimension="attachmentInclination"]');await inclination.fill('20');await inclination.press('Tab');doc=await save(page);
    expect(p(doc,'N0-placed').inclination).toBe(20);expect(JSON.parse(p(doc,'N0-rectangle').points)[0]).toEqual([-25,-10]);await expect(page.locator('#drawing-spacing')).toContainText('N0-attachment');await expect(page.locator('#drawing-message')).toContainText('Nominal local footprint');
    // The screen cannot fabricate a field from geometry alone.
    await page.locator('#drawing-map').check();await expect(page.locator('#drawing-spacing')).toContainText('No current estimated stress map');await expect(page.locator('#drawing-unrolled [data-role="stress-map"]')).toHaveCount(0);
    expect(Number.isFinite(x+y)).toBeTruthy();
  });
}
// Independent integration over local rectangle, with the outward cylinder intersection solved per ray.
function reference({length,width,height,inclination,roll}){
  const a=inclination*Math.PI/180,b=roll*Math.PI/180,n=180;let v=0;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=length*((i+.5)/n-.5),y=width*((j+.5)/n-.5),u=x*Math.cos(b)-y*Math.sin(b),t=x*Math.sin(b)+y*Math.cos(b);
    const z=(Math.sqrt(100**2-t**2)-65+u*Math.sin(a))/Math.cos(a);
    v+=height-Math.max(0,Math.min(height,z));
  }
  return v*length*width/(n*n);
}
test('12 exact rectangular and inclined BRep volumes against independent local-ray integration',async({page})=>{
  test.setTimeout(240000);await page.goto('/modeller.html');
  const cases=[...[[20,15],[35,25],[50,30]].flatMap(([length,width])=>[[0,0],[0,90],[20,30],[-25,45]].map(([inclination,roll])=>({length,width,height:90,inclination,roll})))];
  const r=await page.evaluate(async cases=>{
    const [{createDocument,createEvaluator},{operations},{buildAssembly},{kernelPlan},{createKernelClient}]=await Promise.all([import('/src/app/modeller/document.js'),import('/src/app/modeller/analytic-operations.js'),import('/src/app/modeller/assembly-recipes.js'),import('/src/app/modeller/solid-operations.js'),import('/src/app/modeller/kernel-client.js')]);
    const features=[{id:'s',op:'annulus',params:{outerRadius:100,thickness:10},inputs:[]},{id:'p',op:'line-path',params:{length:800},inputs:[]},{id:'h',op:'sweep-annulus',params:{},inputs:['s','p']}],engine=createEvaluator(operations);
    for(const [i,c] of cases.entries()){const a=buildAssembly({kind:'rectangular-attachment',prefix:'R'+i,host:'h',station:.5,azimuth:(i%4)*90,offset:-35,inclination:c.inclination,roll:c.roll,along:c.length,around:c.width,height:c.height},features,engine.evaluate(createDocument(features,0)).values);features.push(...a.features);}
    const doc=createDocument(features,0),e=engine.evaluate(doc);
    const result=await new Promise((resolve,reject)=>{const c=createKernelClient(v=>{c.destroy();resolve(v);},err=>{c.destroy();reject(Error(err));});c.submit({solids:kernelPlan(doc,e.values),tolerance:.1,angularTolerance:.12,volumeTolerance:1e-5});});
    return {diagnostics:[...e.diagnostics,...result.diagnostics],volumes:Object.fromEntries(result.results.map(([id,v])=>[id,v.volume]))};
  },cases);
  expect(r.diagnostics).toEqual([]);
  for(const [i,c] of cases.entries()){const want=reference(c),got=r.volumes['R'+i+'-attachment'];expect(Math.abs(got-want)/want,'R'+i+' relative volume error').toBeLessThan(1e-4);}
});
