import {expect,test} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const producer=resolve(process.env.LAFEA_PRODUCER_DIR||'.producer-upstream');
const three=resolve(process.env.LAFEA_PRODUCER_THREE||'node_modules/three');
function reference(r){let sum=0;const n=20000,h=Math.PI/n;for(let i=0;i<=n;i++){const t=-Math.PI/2+i*h,c=Math.cos(t),y=r*Math.sin(t),f=2*r*r*c*c*(700-Math.sqrt(500*500-y*y));sum+=f*(i===0||i===n?1:i%2?4:2);}return sum*h/3;}
test('actual producer UI download and native LAFEA edit/reopen across three source axes',async({browser,page})=>{
 test.setTimeout(240000);
 const html=await readFile(join(producer,'index.html'),'utf8'),map=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
 map.imports.three='/__three/build/three.module.js';map.imports['three/addons/']='/__three/examples/jsm/';
 const app=html.replace(/<script type="importmap">[\s\S]*?<\/script>/,'<script type="importmap">'+JSON.stringify(map)+'</script>');
 const server=createServer(async(req,res)=>{try{
   const url=new URL(req.url,'http://localhost');if(url.pathname==='/'||url.pathname==='/index.html'){res.setHeader('content-type','text/html');res.end(app);return;}
   const dep=url.pathname.startsWith('/__three/'),root=dep?three:producer,file=resolve(root,decodeURIComponent(url.pathname.slice(dep?9:1))),rel=relative(root,file);
   if(rel.startsWith('..')||isAbsolute(rel))throw Error('Invalid path');
   res.setHeader('content-type',({'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'})[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.statusCode=404;res.end('Not found');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
 try{
  const {runLafeaExportBrowser}=await import(pathToFileURL(join(producer,'tests/engineering-lafea-export-browser.mjs')).href);
  const ledger=await runLafeaExportBrowser(context,'http://127.0.0.1:'+server.address().port+'/__engineering-test');
  expect(ledger).toHaveLength(3);const dir=join(process.env.RUNNER_TEMP||producer,'cm-lafea-downloads');
  const want=reference(50)-reference(45);
  for(let i=0;i<3;i++){
   const bytes=await readFile(join(dir,'model-'+i+'.json')),doc=JSON.parse(bytes.toString('utf8'));
   await page.goto('/modeller.html');
   const open=async(buffer)=>{await page.locator('#open').setInputFiles({name:'native-source.json',mimeType:'application/json',buffer});await expect(page.locator('#model-status')).toContainText('Model opened');await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:120000});};
   const save=async(selector)=>{const pending=page.waitForEvent('download');await page.locator(selector).click();return readFile(await (await pending).path());};
   const volume=async(id)=>Number(await page.locator('[data-kernel-feature='+JSON.stringify(id)+']').getAttribute('data-volume'));
   await open(bytes);
   const ids=doc.features.filter(f=>f.id.endsWith(':world')&&f.params.dxFSource?.type==='NOZZLE').map(f=>f.id);
   expect(ids).toHaveLength(4);for(const id of ids)expect(await volume(id)).toBeGreaterThan(0);
   for(const k of [0,1])expect(Math.abs(await volume('shell:S:nozzle:N'+k+':world')-want)/want).toBeLessThan(1e-4);
   const saved=JSON.parse((await save('#save')).toString());expect(saved.features).toEqual(doc.features);
   const id='shell:S:nozzle:N1:axis',body='shell:S:nozzle:N1:world',old=await volume(body),length=doc.features.find(f=>f.id===id).params.length;
   await page.locator('[data-feature='+JSON.stringify(id)+']').click();await page.locator('#fields input[name="length"]').fill(String(length+10));await page.getByRole('button',{name:'Apply feature',exact:true}).click();
   const expected=old+Math.PI*(50**2-45**2)*10;
   await expect.poll(async()=>Math.abs(await volume(body)-expected)/expected,{timeout:120000}).toBeLessThan(1e-5);
   await page.locator('#undo').click();await expect.poll(async()=>Math.abs(await volume(body)-old)/old,{timeout:120000}).toBeLessThan(1e-5);
   await page.locator('#redo').click();await expect.poll(async()=>Math.abs(await volume(body)-expected)/expected,{timeout:120000}).toBeLessThan(1e-5);
   const modified=JSON.parse((await save('#save')).toString());expect(modified.features.find(f=>f.id==='shell:S:nozzle:N1:bore').params.length).toBe(length+10);
   expect(modified.features.find(f=>f.id===body).params.dxFSource.componentId).toBe('N1');
   await open(Buffer.from(JSON.stringify(modified)));expect(Math.abs(await volume(body)-expected)/expected).toBeLessThan(1e-5);
   const envelope=await save('#export-engineering');await open(envelope);expect(Math.abs(await volume(body)-expected)/expected).toBeLessThan(1e-5);
   console.log('REAL_PRODUCER_CONSUMER '+JSON.stringify({axis:i,attachments:ids.length,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),volume:await volume(body),expected}));
  }
 }finally{await context.close();await new Promise(r=>server.close(r));}
});
