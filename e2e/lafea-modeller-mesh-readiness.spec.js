import {expect,test} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const f=(id,op,params={},inputs=[])=>({id,op,params,inputs});
test('MP8: current mesh handoff combines native health, mapped intent and an exact Gmsh recipe',async({page})=>{
 test.setTimeout(90000); page.setDefaultTimeout(12000);
 await page.goto('/modeller.html');
 const features=[f('pipe-section','annulus',{outerRadius:18,thickness:4}),f('pipe-path','line-path',{length:48}),
  f('pipe','sweep-annulus',{},['pipe-section','pipe-path']),
  f('pipe-inner','engineering-region',{family:'pipe',role:'inner',tolerance:.001},['pipe','pipe']),
  f('pipe-start','engineering-region',{family:'pipe',role:'start',tolerance:.001},['pipe','pipe']),
  f('start-support','support-intent',{x:'fixed',y:'fixed',z:'fixed'},['pipe-start']),
  f('internal-pressure','pressure-intent',{pressure:1,thrustBasis:'excluded'},['pipe-inner'])];
 await page.getByLabel('Open model').setInputFiles({name:'mesh-handoff.local-stress.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision:0,features}))});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 await page.getByRole('tab',{name:'Mesh',exact:true}).click();
 const prep=page.locator('#mesh-preparation'), status=prep.locator('#mesh-handoff-summary');
 await prep.locator(':scope > summary').click();
 await expect(status).toContainText('Supports: 1 mapped to CAD');
 await expect(status).toContainText('Pressure: 1 mapped to CAD');
 await expect(status).toContainText('check pending or out of date');
 await prep.getByRole('button',{name:'Load current native regions'}).click();
 await prep.getByLabel('Local solid mesh region (optional)').selectOption('pipe-start');
 await prep.getByText('Suggest mesh sizes from native wall',{exact:true}).click();
 await prep.getByLabel('Elements through wall',{exact:true}).fill('1');
 await prep.getByLabel('Far-field/local size ratio',{exact:true}).fill('2');
 await prep.getByLabel('Influence distance / wall thickness',{exact:true}).fill('3');
 await prep.getByRole('button',{name:'Apply suggested sizes'}).click();
 await expect(status).toContainText('Base size: 8 mm');
 await expect(status).toContainText('Local size: 4 mm within 12 mm of pipe-start');
 const health=prep.locator('#geometry-health');
 await health.locator('summary').click();
 await health.getByRole('button',{name:'Check geometry'}).click();
 await expect(status).toContainText('Geometry health: 1/1 clear');
 await prep.getByText('Gmsh command and density sweep',{exact:true}).click();
 await prep.getByLabel('Additional base sizes (mm)').fill('6 4');
 await prep.getByLabel('STEP distance tolerance (mm)').fill('0.001');
 await prep.getByLabel('STEP measure relative tolerance').fill('0.0001');
 const [download]=await Promise.all([page.waitForEvent('download'),prep.getByRole('button',{name:'Prepare and export native geometry'}).click()]);
 const packet=JSON.parse(await readFile(await download.path(),'utf8'));
 expect(packet.bodyIds).toEqual(['pipe']);
 expect(packet.localSizing).toEqual([{regionId:'pipe-start',bodyId:'pipe',sizeMm:4,distanceMm:12}]);
 expect(packet.engineering.solverIntents.map(x=>[x.id,x.mapping,x.applied])).toEqual([
   ['start-support','mapped',false],['internal-pressure','mapped',false]]);
 const command=prep.locator('#mesh-handoff-command');
 const expected='python tools/lafea-mesh/native_solid_mesh.py local-stress-mesh-preparation.json --output mesh-output --sizes 8 6 4 --distance-tolerance-mm 0.001 --measure-relative-tolerance 0.0001 --local-size-ratio 0.5';
 await expect(command).toHaveText(expected);
 await expect(prep).toContainText('Local target sizes (mm): 4, 3, 2');
 const evidence=process.env.MP8_EVIDENCE;
 const returnCommands=[];
 for(const i of [0,1,2]){
  await prep.getByLabel('Density to return').selectOption(String(i));
  const pack=prep.locator('#mesh-handoff-pack-command');
  const expected='python tools/lafea-mesh/pack_mesh_handoff.py local-stress-mesh-preparation.json mesh-output --output mesh-return-density-0'+i+' --density-index '+i;
  await expect(pack).toHaveText(expected);returnCommands.push(await pack.textContent());
  await expect(prep.locator('#mesh-handoff-return-files')).toContainText('mesh-return-density-0'+i);
 }
 await prep.getByRole('button',{name:'Go to mesh inspection',exact:true}).click();
 await expect(page.locator('#mesh-return')).toHaveAttribute('open','');
 await expect(page.locator('#mesh-return > summary')).toBeFocused();
 if(evidence){
  await mkdir(evidence,{recursive:true});await download.saveAs(join(evidence,download.suggestedFilename()));
  await writeFile(join(evidence,'gmsh-command.txt'),await command.textContent());
  await writeFile(join(evidence,'gmsh-return-commands.txt'),returnCommands.join('\n'));
 }
 await prep.getByLabel('Requested mesh size (mm, optional)').fill('10');
 await expect(command).toBeHidden();
 await expect(prep.locator('#mesh-handoff-pack-command')).toBeHidden();
 await expect(status).toContainText('check pending or out of date');
});
