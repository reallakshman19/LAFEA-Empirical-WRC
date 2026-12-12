import {expect} from '@playwright/test';

export async function sendWrcCase(page,id){
 await page.getByRole('tab',{name:'Model',exact:true}).click();
 await expect(page.locator('#kernel-status')).toHaveAttribute('data-state','ready',{timeout:60000});
 const opened=page.context().waitForEvent('page');
 await page.getByRole('button',{name:'Send to WRC 537: '+id,exact:true}).click();
 const calculator=await opened;
 await expect(calculator.locator('.wrc__gov strong')).toBeVisible();
 return calculator;
}

export async function returnWrcCase(page,id,{close=true}={}){
 const calculator=await sendWrcCase(page,id);
 await calculator.getByRole('button',{name:/Send result to model/}).click();
 const result=page.locator('[data-wrc-screen="'+id+'"]');
 await expect(result).toHaveAttribute('data-state','calculated');
 await expect(result).toHaveAttribute('data-geometry','built');
 if(close){await calculator.close();await page.bringToFront();}
 return {calculator,result};
}
