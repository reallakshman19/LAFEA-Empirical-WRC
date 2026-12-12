import {expect,test} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';

test('MP2: exact body colours survive selection, isolation and a rebuilt model',async({page})=>{
 test.setTimeout(65000);await page.setViewportSize({width:1400,height:900});await page.goto('/modeller.html');
 await page.getByRole('button',{name:'Sample: nozzle through a pipe wall'}).click();
 const canvas=page.locator('#canvas'),ready=()=>expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
 await ready();
 const colors=async()=>Object.fromEntries(JSON.parse(await canvas.getAttribute('data-body-colours')));
 const baseline=await colors();expect(Object.keys(baseline).sort()).toEqual(['nozzle-attachment','nozzle-opened-host']);
 expect(new Set(Object.values(baseline)).size).toBe(2);
 await page.locator('[data-feature="nozzle-attachment"]').click();
 await expect(canvas).toHaveAttribute('data-highlighted-body','nozzle-attachment');
 expect(await colors()).toEqual(baseline);
 await page.getByRole('button',{name:'Isolate selected'}).click();
 await expect(canvas).toHaveAttribute('data-hidden','nozzle-opened-host');expect(await colors()).toEqual(baseline);
 await page.getByRole('button',{name:'Zoom to selected'}).click();
 await page.getByRole('button',{name:'Show all',exact:true}).click();
 await page.locator('#show-inputs').check();
 const expanded=await colors();
 for(const [key,value] of Object.entries(baseline))expect(expanded[key]).toBe(value);
 await page.locator('#show-inputs').uncheck();
 await page.reload();await ready();expect(await colors()).toEqual(baseline);
});

test('MP2: axes follow orientation and actual PNG contains the model, axes and stress labels',async({page})=>{
 test.setTimeout(65000);await page.setViewportSize({width:1400,height:900});await page.goto('/modeller.html');
 await page.getByRole('button',{name:'Sample: nozzle through a pipe wall'}).click();
 await returnWrcCase(page,'nozzle-wrc');
 await page.getByRole('button',{name:'3D',exact:true}).click();
 const tools=page.getByRole('group',{name:'3D view tools'}),button=tools.getByRole('button',{name:'Show 3D axes'});
 const axes=page.getByRole('img',{name:/Global orientation/}),host=page.locator('#canvas');
 const surface=page.getByLabel('Shell surface',{exact:true});
 const point=(id)=>host.locator('[data-stress-point="'+id+'"]');
 // Returning this sample selects its governing point (Al on the inside).
 await expect(surface).toHaveValue('l');
 await expect(point('Al')).toHaveAttribute('data-governing','true');
 await expect(point('Al')).toBeVisible();
 await expect(point('Au')).toHaveCount(0);
 await expect(axes).toBeHidden();
 await button.click();await expect(button).toHaveAttribute('aria-pressed','true');await expect(axes).toBeVisible();
 const before=await axes.evaluate(svg=>svg.innerHTML);
 await page.getByLabel('Aligned view',{exact:true}).selectOption('front');
 expect(await axes.evaluate(svg=>svg.innerHTML)).not.toBe(before);
 await button.click();await expect(host).toHaveAttribute('data-axes','off');await expect(axes).toBeHidden();
 await button.click();await expect(host).toHaveAttribute('data-axes','on');
 await expect(surface).toHaveValue('l');
 await expect(point('Al')).toBeVisible();
 await surface.selectOption('u');
 await expect(host).toHaveAttribute('data-stress-surface','u');
 await expect(point('Au')).toBeVisible();
 await expect(point('Al')).toHaveCount(0);
 const [dl]=await Promise.all([page.waitForEvent('download'),tools.getByRole('button',{name:'Save PNG',exact:true}).click()]);
 expect(dl.suggestedFilename()).toBe('local-stress-model-r0.png');
 const bytes=await readFile(await dl.path());
 expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
 expect(bytes.length).toBeGreaterThan(5000);
 const output=process.env.MP2_EVIDENCE;
 if(output){await mkdir(output,{recursive:true});await dl.saveAs(join(output,'mp2-nozzle-wrc.png'));}
 const pixels=await page.evaluate(async png=>{
  const raw=Uint8Array.from(atob(png),char=>char.charCodeAt(0));
  const image=await createImageBitmap(new Blob([raw],{type:'image/png'})),c=document.createElement('canvas');
  c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
  const all=ctx.getImageData(0,0,c.width,c.height).data;
  const center=ctx.getImageData(Math.floor(c.width*.2),Math.floor(c.height*.2),Math.floor(c.width*.6),Math.floor(c.height*.6)).data;
  const corner=ctx.getImageData(c.width-88,c.height-88,80,80).data;
  let model=0,red=0,green=0,amber=0;
  for(let i=0;i<all.length;i+=4){
    if(i<center.length&&Math.abs(center[i]-all[0])+Math.abs(center[i+1]-all[1])+Math.abs(center[i+2]-all[2])>60)model++;
    if(all[i]>180&&all[i+1]>155&&all[i+2]<170&&all[i]>all[i+2]+25)amber++;
  }
  for(let i=0;i<corner.length;i+=4){
    if(corner[i]>180&&corner[i+1]<155&&corner[i+2]<155)red++;
    if(corner[i+1]>160&&corner[i]<190&&corner[i+2]<160)green++;
  }
  return {width:c.width,height:c.height,model,red,green,amber};
 },bytes.toString('base64'));
 console.log(JSON.stringify({...pixels,bytes:bytes.length}));
 expect(pixels.width).toBeGreaterThan(300);expect(pixels.height).toBeGreaterThan(250);
 expect(pixels.model).toBeGreaterThan(1000);
 expect(pixels.red).toBeGreaterThan(10);expect(pixels.green).toBeGreaterThan(10);
 expect(pixels.amber).toBeGreaterThan(30);
});
