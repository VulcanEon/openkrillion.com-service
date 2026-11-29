import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { homePage } from '../src/html.mjs';
import { documents } from '../src/docs.mjs';

const html=homePage();
assert.ok(html.includes('<html lang="el">'));
assert.ok(html.includes('<h1 aria-label="Abyssos">'));
assert.ok(!html.includes('?lang=en'));
for (const [path, doc] of Object.entries(documents())) {
  assert.equal(await readFile('docs/generated' + path, 'utf8'), doc);
}
const scan=async dir=>{for(const entry of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+entry.name;if(entry.isDirectory())await scan(path);else if(/\.(mjs|js|json|jsonc|md|txt|sql|html|css|example)$/.test(path)){const text=await readFile(path,'utf8');assert.ok(!/gh[pousr]_[A-Za-z0-9]{30,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text),'Sensitive material in '+path);}}};
for(const dir of ['src','public','scripts','tests','docs','migrations'])await scan(dir);
const report=JSON.parse(await readFile('docs/build-report.json','utf8'));assert.equal(report.name,'Abyssos');assert.equal(report.rounds.length,7);
const config=JSON.parse(await readFile('wrangler.jsonc','utf8'));assert.equal(config.d1_databases[0].database_id,'00000000-0000-0000-0000-000000000000');assert.ok(!config.account_id);assert.equal(config.vars.REFERENCE_SYNC,'false');
console.log(JSON.stringify({ok:true,pilot:report,publicConfigSanitized:true}));
