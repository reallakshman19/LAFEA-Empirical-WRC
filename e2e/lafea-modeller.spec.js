import { expect, test } from '@playwright/test';

test('construct and edit a local hollow pipe then persist the feature document', async ({page})=>{
  await page.goto('/index.html#EMPIRICAL');
  await page.getByRole('link',{name:'Local modeller'}).click();
  await expect(page).toHaveURL(/modeller\.html/u);
  const add=async(id,op,params)=>{
    await page.getByRole('button',{name:'New feature'}).click();
    await page.getByLabel('Feature name').fill(id);
    await page.getByLabel('Operation').selectOption(op);
    for (const [label,value] of params) await page.getByLabel(label,{exact:true}).fill(value);
    await page.getByRole('button',{name:'Apply feature'}).click();
  };
  await add('section','annulus',[['Outer radius (mm)','100'],['Thickness (mm)','10']]);
  await add('path','line-path',[['Length (mm)','500']]);
  await page.getByRole('button',{name:'New feature'}).click();
  await page.getByLabel('Feature name').fill('pipe');
  await page.getByLabel('Operation').selectOption('sweep-annulus');
  await page.getByLabel('Section',{exact:true}).selectOption('section');
  await page.getByLabel('Path',{exact:true}).selectOption('path');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
  await page.getByRole('button',{name:'section — Annular section'}).click();
  await page.getByLabel('Thickness (mm)').fill('12');
  await page.getByRole('button',{name:'Apply feature'}).click();
  await expect(page.locator('#model-status')).toContainText('2 evaluated · 1 reused');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save model'}).click()]);
  const file=await download.path();
  await page.reload();
  await page.getByLabel('Open model').setInputFiles(file);
  await expect(page.locator('#model-summary')).toContainText('2,984,513.021');
});
