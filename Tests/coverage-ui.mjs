import {launch} from './run.mjs';
import assert from 'node:assert/strict';
await launch(async page=>{
 const sql="INSERT INTO sindo1(mcode,daeju,hidden_field) VALUES ('01','임시가구','hidden_value');\nINSERT INTO unrelated(other) VALUES ('omitted');";
 const click=s=>page.locator(s).first().click(),submit=()=>click('#layer [type=submit]');
 await click('#page [data-fn=bridgeFile]');
 await page.locator('input[type=file]').setInputFiles({name:'가상.sql',mimeType:'text/plain',buffer:Buffer.from(sql)});
 await submit();
 const verify=async parent=>{
  const summary=page.locator(parent+' .sourceCoverage');
  await summary.locator('summary').click();
  assert.equal(await summary.locator('tbody tr').count(),15);
  const text=await summary.innerText();
  assert.match(text,/대상 밖 1열/);assert.match(text,/다른 표의 입력 구문 1개/);
  assert(!/hidden_field|hidden_value|unrelated|omitted/.test(text))
 };
 await verify('#layer');await page.screenshot({path:'artifacts/source-coverage.png'});
 await page.check('#layer input[name=verified]');await submit();
 await page.locator('#layer [name=verified]').waitFor({state:'detached'});
 if(await page.locator('#layer [data-fn=close]').count())await click('#layer [data-fn=close]');
 await verify('#page');
 console.log('PASS table coverage visible before and after transfer without disclosing unknown names or field data');
},{demo:false,entry:'--transition',width:1366,height:880});
