import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {expect} from '@playwright/test';

export async function capture(page,selector,name,dir=process.env.BOOKEY_PLATFORM_CAPTURE){
 const region=page.locator(selector);
 await expect(region).toBeVisible();
 assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 for(const [size,width,height] of [['mobile',360,800],['desktop',1440,1000]]){
  await page.setViewportSize({width,height});
  for(const theme of ['dark','light']){
   await page.getByLabel('Light theme',{exact:true}).setChecked(theme==='light');
   await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
   await region.scrollIntoViewIfNeeded();
   assert.ok(await region.evaluate(el=>el.scrollWidth<=el.clientWidth&&document.documentElement.scrollWidth<=innerWidth),name+' fits '+size);
   const audit=await new AxeBuilder({page}).include(selector)
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
   assert.deepEqual(audit.violations.map(issue=>issue.id),[]);
   if(dir){
    await mkdir(dir,{recursive:true});
    await region.screenshot({path:join(dir,[name,size,theme].join('-')+'.jpg'),quality:80,animations:'disabled',
     mask:[region.locator('[data-sensitive]')],maskColor:'#637387'});
   }
  }
 }
}
