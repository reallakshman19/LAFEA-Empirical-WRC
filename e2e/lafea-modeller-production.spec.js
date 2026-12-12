import {returnWrcCase,sendWrcCase} from './helpers/wrc-roundtrip.js';
import {expect,test} from '@playwright/test';
async function sample(page){
  await page.goto('/modeller.html');
  await page.getByRole('button',{name:'Sample: nozzle through a pipe wall'}).click();
  await expect(page.getByRole('button',{name:'Send to WRC 537: nozzle-wrc'})).toBeVisible();
}
test('linked parameters update live results and undo restores them',async({page})=>{
  test.setTimeout(120000);await sample(page);
  const {result:wrc}=await returnWrcCase(page,'nozzle-wrc'),before=await wrc.getAttribute('data-stress');
  await page.getByRole('tab',{name:'Model',exact:true}).click();
  if(!await page.locator('#feature-utilities').evaluate(node=>node.open))await page.locator('#feature-utilities > summary').click();await page.getByText('Engineering parameters',{exact:true}).click();
  const input=page.getByLabel('nozzle-section · Outer radius (mm)',{exact:true});await input.fill('40');await input.press('Tab');
  await expect(wrc).toHaveAttribute('data-state','stale');await returnWrcCase(page,'nozzle-wrc');await expect(wrc).not.toHaveAttribute('data-stress',before);
  await page.locator('#undo').click();await returnWrcCase(page,'nozzle-wrc');await expect(wrc).toHaveAttribute('data-stress',before,{timeout:60000});
});
test('visibility is view-only and calculator transfer opens the existing case',async({page})=>{
  test.setTimeout(120000);await sample(page);
  const {result:wrc}=await returnWrcCase(page,'nozzle-wrc'),before=await wrc.getAttribute('data-stress');
  await page.getByRole('tab',{name:'Model',exact:true}).click();
  await expect(page.getByLabel('Show nozzle-opened-host in 3-D',{exact:true})).toBeVisible({timeout:60000});
  await page.locator('[data-feature="nozzle-attachment"]').click();await page.getByRole('button',{name:'Isolate selected'}).click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-hidden','nozzle-opened-host');
  await expect(wrc).toHaveAttribute('data-stress',before);
  await page.getByRole('button',{name:'Show all',exact:true}).click();
  const calculator=await sendWrcCase(page,'nozzle-wrc');
  await expect(calculator.locator('.wrc__gov strong')).toHaveText(Number(before).toFixed(2)+' MPa',{timeout:60000});
  await calculator.close();
});

test('catalogue dimensions and cancellation are editable, not solver gates',async({page})=>{
  await page.goto('/modeller.html');await page.getByText('New model from engineering template',{exact:true}).click();await page.getByLabel('Engineering template',{exact:true}).selectOption('nozzle-on-pipe');await page.getByLabel('Host NPS / schedule (optional)',{exact:true}).selectOption(JSON.stringify([2,'Sch 40']));await expect(page.getByLabel('Host outside diameter (mm)',{exact:true})).toHaveValue('60.32');await expect(page.getByLabel('Host wall (mm)',{exact:true})).toHaveValue('3.91');await page.getByLabel('Host wall (mm)',{exact:true}).fill('4');await expect(page.getByLabel('Host NPS / schedule (optional)',{exact:true})).toHaveValue('');
  await page.locator('#model-settings summary').click();await page.getByRole('button',{name:'Cancel geometry computation',exact:true}).click();await expect(page.locator('#kernel-status')).toContainText('model remains editable');await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Save model',exact:true})).toBeEnabled();
});

for(const family of ['nozzle-on-pipe','trunnion-on-pipe','trunnion-on-elbow','nozzle-on-sphere'])test('create native engineering template '+family,async({page})=>{
  test.setTimeout(120000);await page.goto('/modeller.html');await page.getByText('New model from engineering template',{exact:true}).click();await page.getByLabel('Engineering template',{exact:true}).selectOption(family);
  const data={prefix:'test-attachment',hostOD:'220',hostWall:'20',hostLength:'300',bendRadius:'330',bendAngle:'90',attachmentOD:'60',attachmentWall:'5',projection:'75',overlap:'25',station:'.5',azimuth:'0',weldSize:'5',tolerance:'.001',Fx:'500',Fy:'-400',Fz:'3000',Mx:'-150000',My:'-250000',Mz:'-80000',pressure:'1',corrosionAllowance:'0',Kn:'1',Kb:'1'};
  const form=page.locator('details').filter({has:page.getByText('New model from engineering template',{exact:true})});
  for(const [key,value] of Object.entries(data)){const input=form.locator('input[name="'+key+'"]');if(await input.count())await input.fill(value);}
  for(const [key,value] of Object.entries({construction:'hollow',weldType:'groove',createRegions:'yes',pressureMethod:'THIN',coordinate:'LINEAR_GAMMA',thrustBasis:'excluded'})){const input=form.locator('select[name="'+key+'"]');if(await input.count())await input.selectOption(value);}
  page.once('dialog',d=>d.accept());await form.getByRole('button',{name:'Create template model',exact:true}).click();await expect(page.locator('[data-feature="test-attachment-host-inner"]')).toBeVisible();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
});

test('native retry preserves the model and measures worker time',async({page})=>{
  test.setTimeout(120000);await sample(page);await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});const count=await page.locator('#feature-count').textContent();
  await page.locator('#model-settings > summary').click();await page.getByRole('button',{name:'Cancel geometry computation'}).click();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','idle');await page.getByRole('button',{name:'Retry exact geometry'}).click();await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});await expect(page.locator('#kernel-status')).toContainText('worker round trip');await expect(page.locator('#feature-count')).toHaveText(count);
});

test('current WRC CSV and saved model comparison use real downloads',async({page})=>{
  test.setTimeout(120000);await sample(page);
  await returnWrcCase(page,'nozzle-wrc');
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'Export current WRC results CSV'}).click();const csv=await d;expect(csv.suggestedFilename()).toMatch(/local-stress-results-r\d+\.csv/);const stream=await csv.createReadStream();let text='';for await(const chunk of stream)text+=chunk.toString();expect(text).toContain('"nozzle-wrc"');expect(text).toContain('"calculated"');
  const saved=page.waitForEvent('download');await page.locator('#save').click();const model=await saved;const path=await model.path();await page.getByRole('tab',{name:'Model',exact:true}).click();await page.locator('#feature-utilities > summary').click();await page.getByText('Compare saved model',{exact:true}).click();await page.getByLabel('Compare with saved model').setInputFiles(path);await expect(page.getByText('changed (0):',{exact:false})).toBeVisible();
});

test('actual orthographic surface picks, measurement overlay and cancellation',async({page})=>{
 test.setTimeout(120000);await page.goto('/modeller.html');await page.getByLabel('Open model').setInputFiles({name:'measurement-box.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision:1,features:[{id:'box',op:'solid-box',params:{x:100,y:100,z:100},inputs:[]}]}))});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 await page.locator('#workspace-layout').selectOption('three');await page.locator('#projection-mode').selectOption('orthographic');await page.locator('#aligned-view').selectOption('front');await page.locator('#fit').click();
 await page.locator('#feature-utilities > summary').click();await page.getByText('Measure between surface points',{exact:true}).click();await page.getByLabel('Pick surface points',{exact:true}).check();
 const canvas=page.locator('#canvas canvas'),rect=await canvas.boundingBox(),span=Math.min(rect.width,rect.height);
 const pick=(x,y)=>page.mouse.click(rect.x+rect.width/2+x*span,rect.y+rect.height/2+y*span);
 const output=page.locator('[data-role="point-measurement"]');
 await pick(-.10,0);await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','1');await pick(.10,0);await expect(output).toContainText('Distance');await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','2');
 // Orthographic fit: visible model half-height = (sqrt(3)*50)*1.15*max(1,1/aspect).
 const expected=.4*50*Math.sqrt(3)*1.15;await expect(output).toHaveAttribute('data-measurement','distance');const actual=Number(await output.getAttribute('data-value'));expect(Math.abs(actual-expected)).toBeLessThan(.1);
 await page.getByLabel('Measurement type',{exact:true}).selectOption('angle');await pick(-.10,0);await pick(0,0);await pick(0,-.10);await expect(output).toHaveAttribute('data-measurement','angle');expect(Math.abs(Number(await output.getAttribute('data-value'))-90)).toBeLessThan(.1);await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','3');
 const k=2*50*Math.sqrt(3)*1.15;await page.getByLabel('Measurement type',{exact:true}).selectOption('distance');
 for(const d of [.04,.06,.08,.12,.16]){await pick(-d,0);await pick(d,0);await expect(output).toHaveAttribute('data-measurement','distance');expect(Math.abs(Number(await output.getAttribute('data-value'))-2*d*k)).toBeLessThan(.15);}
 await page.getByLabel('Measurement type',{exact:true}).selectOption('angle');
 for(const degrees of [30,45,60,120,135]){const a=degrees*Math.PI/180;await pick(.10,0);await pick(0,0);await pick(.10*Math.cos(a),-.10*Math.sin(a));await expect(output).toHaveAttribute('data-measurement','angle');expect(Math.abs(Number(await output.getAttribute('data-value'))-degrees)).toBeLessThan(.5);}
 await page.keyboard.press('Escape');await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','0');await page.getByLabel('Pick surface points',{exact:true}).check();await pick(-.10,0);await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','1');
 await page.locator('#model-settings > summary').click();await page.getByRole('button',{name:'Cancel geometry computation'}).click();await expect(page.locator('#canvas')).toHaveAttribute('data-measurement-points','0');await expect(output).not.toContainText('Angle 90.000°');
});

test('actual current estimated map probe at twelve physical locations',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:1440,height:900});await sample(page);await returnWrcCase(page,'nozzle-wrc');await page.locator('#workspace-layout').selectOption('drawing');await page.locator('#unrolled-options > summary').click();await page.locator('#drawing-map').check();
 const svg=page.locator('#drawing-unrolled svg[data-view="unrolled"]'),out=page.locator('[data-role="modeller-stress-probe"]');
 await expect(page.locator('[data-role="stress-map-legend"]')).toBeVisible();await page.getByLabel('Probe estimated stress map',{exact:true}).check();
 for(const fraction of [.1,.3,.7,.9])for(const angle of [45,135,225]){
  await svg.scrollIntoViewIfNeeded();const p=await svg.evaluate((s,{fraction,angle})=>{const v=s.viewBox.baseVal,q=new DOMPoint(40+(v.width-56)*fraction,24+(v.height-46)*angle/360).matrixTransform(s.getScreenCTM());return{x:q.x,y:q.y,angleTol:720/((v.height-46)*Math.abs(s.getScreenCTM().d))};},{fraction,angle});
  await page.mouse.click(p.x,p.y);await expect(out).toHaveAttribute('data-state',/inside|estimated/);await expect.poll(async()=>Math.abs(Number(await out.getAttribute('data-angle'))-angle)).toBeLessThan(p.angleTol);
  if(await out.getAttribute('data-state')==='estimated'){const value=Number(await out.getAttribute('data-value'));expect(Number.isFinite(value)&&value>=0).toBe(true);await expect(out).toContainText("App's estimate");}
 }
 await page.keyboard.press('Escape');await expect(out).not.toHaveAttribute('data-state',/inside|estimated/);
});

test('CSV and compare retain current status through model edit, undo and reopen',async({page})=>{
 test.setTimeout(120000);await sample(page);
 const {result:wrc}=await returnWrcCase(page,'nozzle-wrc'),before=Number(await wrc.getAttribute('data-stress'));
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 const save=async()=>{const p=page.waitForEvent('download');await page.locator('#save').click();return (await p).path();};
 const exportCsv=async()=>{if(!await page.locator('#workspace-results').evaluate(e=>e.open))await page.locator('#workspace-results > summary').click();const p=page.waitForEvent('download');await page.getByRole('button',{name:'Export current WRC results CSV'}).click();const d=await p;let s='';for await(const c of await d.createReadStream())s+=c.toString();return s;};
 const original=await save();await page.locator('#feature-utilities > summary').click();await page.getByText('Compare saved model',{exact:true}).click();
 const compare=page.getByLabel('Compare with saved model');
 await compare.setInputFiles(original);await expect(page.getByText('changed (0):',{exact:false})).toBeVisible();
 expect(await exportCsv()).toContain('"calculated"');await page.getByRole('tab',{name:'Model',exact:true}).click();
 if(!await page.locator('#feature-utilities').evaluate(node=>node.open))await page.locator('#feature-utilities > summary').click();await page.getByText('Engineering parameters',{exact:true}).click();const radius=page.getByLabel('nozzle-section · Outer radius (mm)',{exact:true});
 await radius.fill('40');await radius.press('Tab');await expect(wrc).toHaveAttribute('data-state','stale');
 expect(await exportCsv()).not.toContain('"calculated"');await returnWrcCase(page,'nozzle-wrc');await expect(wrc).not.toHaveAttribute('data-stress',String(before));
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await compare.setInputFiles(original);await expect(page.getByText(/changed \([1-9][0-9]*\):/)).toBeVisible();
 const changed=await exportCsv();expect(changed).toContain('"calculated"');expect(changed).not.toBe(await (async()=>{await page.locator('#undo').click();await returnWrcCase(page,'nozzle-wrc');await expect(wrc).toHaveAttribute('data-stress',String(before));return exportCsv();})());
 await page.getByLabel('Open model').setInputFiles(original);await expect(wrc).not.toHaveAttribute('data-state','calculated');await returnWrcCase(page,'nozzle-wrc');await expect(wrc).toHaveAttribute('data-stress',String(before));await page.getByRole('tab',{name:'Model',exact:true}).click();await compare.setInputFiles(original);await expect(page.getByText('changed (0):',{exact:false})).toBeVisible();
});
