import {expect,test} from '@playwright/test';
async function sample(page){
  await page.goto('/modeller.html');
  await page.getByRole('button',{name:'Sample: nozzle through a pipe wall'}).click();
  await expect(page.locator('[data-wrc-screen="nozzle-wrc"]')).toHaveAttribute('data-state','calculated',{timeout:60000});
}
test('linked parameters update live results and undo restores them',async({page})=>{
  test.setTimeout(120000);await sample(page);
  const wrc=page.locator('[data-wrc-screen="nozzle-wrc"]'),before=await wrc.getAttribute('data-stress');
  await page.getByText('Engineering parameters',{exact:true}).click();
  const input=page.getByLabel('nozzle-section · Outer radius (mm)',{exact:true});await input.fill('40');await input.press('Tab');
  await expect(wrc).toHaveAttribute('data-state','calculated',{timeout:60000});await expect(wrc).not.toHaveAttribute('data-stress',before);
  await page.locator('#undo').click();await expect(wrc).toHaveAttribute('data-stress',before,{timeout:60000});
});
test('visibility is view-only and calculator transfer opens the existing case',async({page,context})=>{
  test.setTimeout(120000);await sample(page);
  const wrc=page.locator('[data-wrc-screen="nozzle-wrc"]'),before=await wrc.getAttribute('data-stress');
  await expect(page.getByLabel('Show nozzle-opened-host in 3-D',{exact:true})).toBeVisible({timeout:60000});
  await page.locator('[data-feature="nozzle-attachment"]').click();await page.getByRole('button',{name:'Isolate selected'}).click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-hidden','nozzle-opened-host');
  await expect(wrc).toHaveAttribute('data-stress',before);
  await page.getByRole('button',{name:'Show all',exact:true}).click();
  const opened=context.waitForEvent('page');await page.getByRole('button',{name:'Open in WRC calculator: nozzle-wrc'}).click();const calculator=await opened;
  await expect(calculator.locator('.wrc__gov strong')).toHaveText(Number(before).toFixed(2)+' MPa',{timeout:60000});
  await calculator.close();
});

test('catalogue dimensions and cancellation are editable, not solver gates',async({page})=>{
  await page.goto('/modeller.html');await page.getByText('New model from engineering template',{exact:true}).click();await page.getByLabel('Engineering template',{exact:true}).selectOption('nozzle-on-pipe');await page.getByLabel('Host NPS / schedule (optional)',{exact:true}).selectOption(JSON.stringify([2,'Sch 40']));await expect(page.getByLabel('Host outside diameter (mm)',{exact:true})).toHaveValue('60.32');await expect(page.getByLabel('Host wall (mm)',{exact:true})).toHaveValue('3.91');await page.getByLabel('Host wall (mm)',{exact:true}).fill('4');await expect(page.getByLabel('Host NPS / schedule (optional)',{exact:true})).toHaveValue('');
  await page.locator('#model-settings summary').click();await page.getByRole('button',{name:'Cancel geometry computation',exact:true}).click();await expect(page.locator('#kernel-status')).toContainText('model remains editable');await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Save model',exact:true})).toBeEnabled();
});
