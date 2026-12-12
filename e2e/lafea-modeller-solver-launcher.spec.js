import {test,expect} from '@playwright/test';
import {benchmarkModel} from './fixtures/attachment-edit-model.js';
import {returnWrcCase} from './helpers/wrc-roundtrip.js';

test('Solver / WRC icon is keyboard reachable and opens shell tools without solving',async({page,context})=>{
 await page.setViewportSize({width:1024,height:768});
 await page.goto('/modeller.html');
 const mesh=page.getByRole('tab',{name:'Mesh',exact:true});
 const tool=page.getByRole('button',{name:'Solver / WRC',exact:true});
 const panel=page.getByRole('dialog',{name:'Solver / WRC',exact:true});
 await tool.focus();await tool.press('Enter');
 await expect(panel).toBeVisible();
 await page.keyboard.press('Escape');await expect(panel).toBeHidden();await expect(tool).toBeFocused();
 await tool.press('Space');await expect(panel).toBeVisible();
 await expect(tool.locator('svg')).toBeVisible();
 const list=page.locator('.model-workflow-nav');
 expect(await list.evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThan(2);
 await panel.getByRole('button',{name:'Open shell FE tools'}).click();
 await expect(mesh).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#model-shell-fe-tools summary')).toBeFocused();
 await expect(page.locator('#model-shell-fe-tools')).toHaveAttribute('open','');
 await expect(page.locator('#workspace-results')).not.toHaveAttribute('open','');
 expect(context.pages()).toHaveLength(1);
});

test('Solver / WRC reaches the existing load cases, then returns a real result',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/modeller.html');
 await page.getByRole('button',{name:'Solver / WRC',exact:true}).click();
 await page.getByRole('button',{name:'Open WRC load cases',exact:true}).click();
 await expect(page.getByRole('heading',{name:'WRC 537 load cases',exact:true})).toBeFocused();
 await expect(page.locator('#wrc-send-cases')).toContainText('Create or open an attachment');
 await page.getByLabel('Open model').setInputFiles({name:'reinforced.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(benchmarkModel(false)))});
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:90000});
 await page.getByRole('button',{name:'Solver / WRC',exact:true}).click();
 await page.getByRole('button',{name:'Open WRC load cases',exact:true}).click();
 const {result}=await returnWrcCase(page,'a1-nozzle-wrc');
 await expect(result).toHaveAttribute('data-state','calculated');
 await expect(result.locator('tbody tr')).toHaveCount(16);
 await expect(page.getByRole('tab',{name:'View Result',exact:true})).toHaveAttribute('aria-selected','true');
});
