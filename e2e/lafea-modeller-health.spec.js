import {expect,test} from '@playwright/test';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';

const box=(id,x,y,z)=>({id,op:'solid-box',params:{x,y,z},inputs:[]});
async function open(page,features) {
  await page.getByLabel('Open model').setInputFiles({name:'health-fixture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({schema:'local-stress/1',revision:0,features}))});
}
async function check(page) {
  await page.getByRole('tab',{name:'Mesh',exact:true}).click();
  const prep=page.locator('#mesh-preparation');
  if (!(await prep.evaluate(node=>node.open))) await prep.locator(':scope > summary').click();
  const panel=page.locator('#geometry-health');
  if (!(await panel.evaluate(node=>node.open))) await panel.locator('summary').click();
  await panel.getByRole('button',{name:'Check geometry',exact:true}).click();
  await expect(panel.getByRole('status')).toHaveAttribute('data-state',/^(ok|review)$/);
  return panel;
}
test('MP6: real nozzle BReps and WRC receipt are unchanged by an advisory check',async({page})=>{
  test.setTimeout(60000);
  await page.goto('/modeller.html');
  await page.getByRole('button',{name:'Sample: nozzle through a pipe wall'}).click();
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
  await returnWrcCase(page,'nozzle-wrc');
  const wrc=page.locator('[data-wrc-screen="nozzle-wrc"]');
  const before=await wrc.getAttribute('data-stress');
  const panel=await check(page);
  await expect(panel.locator('[data-health-body]')).toHaveCount(2);
  await expect(panel.locator('[data-health-body][data-state="ok"]')).toHaveCount(2);
  await expect(wrc).toHaveAttribute('data-stress',before);
  await expect(page.getByRole('button',{name:'Save model',exact:true})).toBeEnabled();
});
test('MP6: thin native plate warns, highlights, and expires after a mesh-size change or edit',async({page})=>{
  test.setTimeout(60000);
  await page.goto('/modeller.html');
  await open(page,[box('plate',100,50,.2)]);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
  await page.getByRole('checkbox',{name:'Show plate in 3-D',exact:true}).uncheck();
  const panel=await check(page);
  const row=panel.locator('[data-health-body="plate"]');
  await expect(row).toHaveAttribute('data-state','warning');
  await expect(row).toContainText('shortest edge 0.2 mm');
  await row.getByRole('button').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-advisory-bodies','["plate"]');
  await page.getByLabel('Requested mesh size (mm, optional)',{exact:true}).fill('4');
  await expect(panel.getByRole('status')).toHaveAttribute('data-state','stale');
  await expect(page.locator('#canvas')).toHaveAttribute('data-advisory-bodies','[]');
  await check(page);
  await expect(panel).toContainText('edge 2 mm; face 4 mm²');
  await open(page,[box('plate',100,50,5)]);
  await expect(panel.getByRole('status')).toHaveAttribute('data-state','stale');
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:45000});
  await check(page);
  await expect(row).toHaveAttribute('data-state','ok');
});
test('MP6: disjoint union is a split native body and a failed body is not counted as healthy',async({page})=>{
  test.setTimeout(60000);
  await page.goto('/modeller.html');
  await open(page,[box('base',10,10,10),{id:'offset',op:'translate',params:{dx:30,dy:0,dz:0},inputs:['base']},
    {id:'split',op:'union',params:{},inputs:['base','offset']},
    {id:'empty-common',op:'intersect',params:{},inputs:['base','offset']}]);
  await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','warning',{timeout:45000});
  const panel=await check(page);
  const split=panel.locator('[data-health-body="split"]');
  await expect(split).toHaveAttribute('data-state','invalid');
  await expect(split).toContainText('Expected one solid, found 2.');
  await expect(panel.locator('[data-health-body="empty-common"]')).toHaveAttribute('data-state','unavailable');
  await expect(panel.getByRole('status')).toHaveText('0 ok · 0 warning · 1 invalid · 1 unavailable');
});

test('MP6: OpenCascade identifies an open native solid as invalid',async({page})=>{
  test.setTimeout(60000);
  await page.goto('/modeller.html');
  const row=await page.evaluate(async()=> (await import('/e2e/fixtures/modeller-health-invalid.js')).inspectOpenSolid());
  expect(row.state).toBe('invalid');
  expect(row.metrics).toMatchObject({valid:false,solids:1});
  expect(row.findings).toContain('OpenCascade reports invalid geometry.');
});
