import {expect,test} from '@playwright/test';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
test('24 actual external assembly mesh handoffs use current model and advisory audit',async({page})=>{
 test.setTimeout(360000);await page.goto('/modeller.html');
 const dir=process.env.MESH_HANDOFF_DIR||'reports/mesh-handoffs',conformal=!!process.env.MESH_HANDOFF_DIR,files=(await readdir(dir)).filter(n=>conformal?/^pair-\d+-density-00\.json$/.test(n):/^assembly-\d+\.json$/.test(n)).sort();expect(files).toHaveLength(24);
 const first=JSON.parse(await readFile(join(dir,files[0]),'utf8'));expect(first.sourceBinding).toBeTruthy();
 await page.getByLabel('Open model').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(first.sourceBinding)});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:180000});
 await page.getByText('Inspect returned solid mesh',{exact:true}).click();
 await page.getByLabel('Mesh audit volume relative tolerance',{exact:true}).fill('0.03');
 await page.getByLabel('Area relative tolerance',{exact:true}).fill('0.03');
 await page.getByLabel('Native reference relative tolerance',{exact:true}).fill('0.0001');
 if(conformal)await page.getByLabel('Shared interface coordinate tolerance (mm, for conformal meshes)',{exact:true}).fill('0.000001');
 const receipts=[];
 for(const file of files){
  const start=performance.now();
  try{
   const source=JSON.parse(await readFile(join(dir,file),'utf8'));
   await page.getByLabel('External mesh handoff',{exact:true}).setInputFiles(join(dir,file));
   await expect(page.locator('#mesh-return-status')).toHaveAttribute('data-state','ready',{timeout:30000});
   const status=await page.locator('#mesh-return-status').textContent(),auditMs=performance.now()-start;
   if(file===files[0]){
    await page.getByRole('button',{name:'Re-audit current mesh'}).click();
    await expect(page.locator('#mesh-return-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await page.getByLabel('Show returned mesh overlay',{exact:true}).check();
    await expect(page.locator('#canvas')).toHaveAttribute('data-returned-mesh','visible');
    const regions=page.locator('#mesh-return-region option');
    if(await regions.count()>1)await page.locator('#mesh-return-region').selectOption({index:1});
    await page.getByLabel('Show returned mesh overlay',{exact:true}).uncheck();
    await expect(page.locator('#canvas')).toHaveAttribute('data-returned-mesh','hidden');
   }
   const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export engineering mesh handoff'}).click()]);
   const out=JSON.parse(await readFile(await download.path(),'utf8'));
   const bound=out.review.results.filter(r=>r.bound&&r.state==='audited').length;
   expect(out.meshEngineering.sourceRevision).toBe(out.review.currentRevision);
   expect(out.meshEngineering.solverReady).toBe(false);
   expect(out.review.results.every(r=>r.correspondence?.state==='unavailable')).toBe(true);
   const valid=bound===2&&out.solverReady===false&&out.review.currentSource===true&&out.review.interfaceStatus===(conformal?'conformal-geometry':'not-verified')&&JSON.stringify(out.review.bodyIds)===JSON.stringify(source.bodyIds)&&status.includes('2/2 current body meshes audited');
   receipts.push({file,bodyIds:source.bodyIds,bound,interfaceStatus:out.review.interfaceStatus,currentSource:out.review.currentSource,solverReady:out.solverReady,auditMs,exportMs:performance.now()-start,valid,status});
  }catch(error){receipts.push({file,valid:false,error:String(error?.message??error),elapsedMs:performance.now()-start});}
  console.log('native handoff receipt '+JSON.stringify(receipts.at(-1)));
 }
 await mkdir('reports/native-handoff-receipts',{recursive:true});
 await writeFile('reports/native-handoff-receipts/'+(conformal?'conformal':'independent')+'.json',JSON.stringify(receipts,null,2));
 expect(receipts).toHaveLength(24);
 expect(receipts.filter(r=>!r.valid),JSON.stringify(receipts.filter(r=>!r.valid))).toHaveLength(0);
});
