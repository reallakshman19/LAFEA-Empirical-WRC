import {expect,test} from '@playwright/test';
test('native pipe engineering region and committed document survive reload',async ({page})=>{
  test.setTimeout(120000);
  await page.goto('/modeller.html');
  const add=async(id,op,params={},refs={})=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
    for(const [label,value] of Object.entries(params)){
      const field=page.getByLabel(label,{exact:true});
      if(typeof value==='number')await field.fill(String(value));else await field.selectOption(value);
    }
    for(const [label,value] of Object.entries(refs))await page.getByLabel(label,{exact:true}).selectOption(value);
    await page.getByRole('button',{name:'Apply feature'}).click();
  };
  await add('section','annulus',{'Outer radius (mm)':100,'Thickness (mm)':10});
  await add('path','line-path',{'Length (mm)':500});
  await add('pipe','sweep-annulus',{}, {Section:'section',Path:'path'});
  await add('pressure','engineering-region',{'Native host family':'pipe','Physical region':'inner','Region tolerance (mm)':0.001},{'Target body':'pipe','Native root':'pipe'});
  const region=page.locator('[data-region="pressure"]');
  await expect(region).toHaveAttribute('data-state','resolved',{timeout:60000});
  expect(Number(await region.getAttribute('data-area'))).toBeCloseTo(2*Math.PI*90*500,3);
  await page.getByRole('button',{name:'section — Annular section'}).click();
  await page.getByLabel('Thickness (mm)').fill('12');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await page.reload();
  await expect(page.locator('[data-feature="pressure"]')).toBeVisible();
  await expect(region).toHaveAttribute('data-state','resolved',{timeout:60000});
  expect(Number(await region.getAttribute('data-area'))).toBeCloseTo(2*Math.PI*88*500,3);
  // A real subtract descendant must retain the inner host surface minus the bore intersection.
  await add('bore','solid-cylinder',{'Radius (mm)':8,'Length (mm)':40});
  await add('placed','place-on-surface',{'Host station (0–1)':0.5,'Azimuth (degrees)':0,'Normal offset (mm)':-20,'Inclination (degrees)':0,'Roll (degrees)':0},{'Attachment body':'bore','Native shell host':'pipe'});
  await add('cut','subtract',{}, {'Target body':'pipe','Tool body':'placed'});
  await add('cut-pressure','engineering-region',{'Native host family':'pipe','Physical region':'inner','Region tolerance (mm)':0.001},{'Target body':'cut','Native root':'pipe'});
  const cutRegion=page.locator('[data-region="cut-pressure"]');
  await expect(cutRegion).toHaveAttribute('data-state','resolved',{timeout:60000});
  const lost=2*Math.PI*88*500-Number(await cutRegion.getAttribute('data-area'));
  // Radial projected bore disk: curved area differs slightly from pi*r^2.
  expect(lost).toBeGreaterThan(Math.PI*64-0.01);
  expect(lost).toBeLessThan(Math.PI*64*1.01);
  await page.getByRole('button',{name:'New model (clear current)'}).click();
  await page.reload();
  await expect(page.locator('[data-feature="pressure"]')).toHaveCount(0);
  await page.getByLabel('Recover committed edits in this tab').uncheck();
  await page.reload();
  await expect(page.getByLabel('Recover committed edits in this tab')).not.toBeChecked();
});
