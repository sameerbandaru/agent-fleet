import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// Ground truth for our four synthetic pages only. Not an automatic approval.
const terms = 'Cancel by 6 PM on 18 December for a full refund.';
const button = 'Confirm booking';
function extraction(text) {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.split(button).length !== 2) return 'inconclusive';
  const pieces = normalized.split(terms);
  if (pieces.length === 1) return 'not found in extracted text';
  if (pieces.length !== 2) return 'inconclusive';
  return pieces[0].includes(button) ? 'text after action' : 'text before action';
}
assert.equal(extraction(''), 'inconclusive');
assert.equal(extraction(terms), 'inconclusive');
assert.equal(extraction([terms, terms, button].join(' ')), 'inconclusive');
assert.equal(extraction([button, terms, button].join(' ')), 'inconclusive');

const output = resolve('.data', 'ship-check-local');
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome',headless:true});
const rows = [];
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({viewport:{width,height:844}});
    await page.route(/^https?:/, route => route.abort());
    for (const [name, expected] of Object.entries({
      approved:'before', candidate:'after', corrected:'before', missing:'absent'
    })) {
      await page.goto(pathToFileURL(resolve('demo','ship-check',name+'.html')).href);
      await page.evaluate(() => document.fonts.ready);
      const action = page.locator('#checkout');
      assert.equal(await action.innerText().then(t=>t.trim().toLowerCase()), button.toLowerCase());
      const cta = await action.boundingBox();
      assert.ok(cta && cta.height > 0 && cta.width > 0);
      const policy = page.locator('#policy');
      const rect = await policy.boundingBox({timeout:1500}).catch(()=>null);
      const placement = !rect ? 'absent' : rect.y + rect.height <= cta.y ? 'before'
        : rect.y >= cta.y + cta.height ? 'after' : 'overlap';
      assert.equal(placement, expected);
      if (rect) assert.equal((await policy.innerText()).trim(),terms);
      const text = await page.locator('body').innerText();
      const result = extraction(text);
      assert.equal(result, expected === 'absent' ? 'not found in extracted text' : 'text '+expected+' action');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const file = name+'-'+width;
      await page.screenshot({path:resolve(output,file+'.png'),fullPage:true});
      await writeFile(resolve(output,file+'.txt'),text);
      rows.push({name,width,placement,extracted:result});
    }
    await page.close();
  }
} finally { await browser.close(); }
await writeFile(resolve(output,'results.json'), JSON.stringify({source:'local Chrome, not Monid',rows},null,2));
console.table(rows);
console.log('Local Chrome fixtures only. No Monid call. Provider cost and visual placement unverified.');
