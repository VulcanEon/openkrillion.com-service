import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.mjs';
import { PILOT, greekPilot } from '../src/content/pilot.mjs';
const pilot = greekPilot('2026-11-29');
import { documents } from '../src/docs.mjs';
import { athensDate, resetAt, normalize, matchAnswer, TIERS } from '../public/rules.mjs';
import { homePage } from '../src/html.mjs';

function database(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0002_pause.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0003_answer_id.sql',import.meta.url),'utf8'));
  const prepare=sql=>({
    bind(...args){
      const s=db.prepare(sql);
      return {
        async first(){return s.get(...args)||null},
        async all(){return {results:s.all(...args)}},
        async run(){const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
      };
    },
    async first(){return db.prepare(sql).get()||null},
  });
  return{prepare,async batch(statements){db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close()};
}
function service(db=database()){const env={DB:db,BUCKET:{put:async()=>{},get:async()=>null},LOCAL_DEVELOPMENT:'true',REFERENCE_SYNC:'false',ASSETS:{fetch:async()=>new Response('not found',{status:404})}};let cookie='';return{env,async call(path,data,extra={}){const r=await worker.fetch(new Request('http://localhost:3051'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json','Cookie':cookie,...extra}}),...(data===undefined?{headers:{Cookie:cookie,...extra}}:{})}),env,{});if(r.headers.get('Set-Cookie'))cookie=r.headers.get('Set-Cookie').split(';')[0];return{status:r.status,body:await r.json()}},cookie:()=>cookie};}

test('Athens dates advance at local midnight on both DST transition weekends', () => {
  for (const [day, end, hours] of [
    ['2026-03-28','2026-03-28T22:00:00Z',24], ['2026-03-29','2026-03-29T21:00:00Z',23],
    ['2026-10-24','2026-10-24T21:00:00Z',24], ['2026-10-25','2026-10-25T22:00:00Z',25],
    ['2026-12-31','2026-12-31T22:00:00Z',24],
  ]) {
    const reset = resetAt(day);
    const yesterday = new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
    assert.equal(reset, Date.parse(end));
    assert.equal((reset-resetAt(yesterday))/3600000, hours);
    assert.equal(athensDate(reset-1), day);
    assert.notEqual(athensDate(reset), day);
  }
});

test('the complete pilot has distinct answer IDs and unambiguous normalized aliases', () => {
  assert.deepEqual(PILOT.map(p=>p.answers.length), [30,23,24,23,12,20,11]);
  const ids = new Set();
  for (const p of pilot.prompts) {
    assert.ok(p.rule && p.sources.length);
    for (const answer of p.answers) {
      assert.ok(!ids.has(answer.id) && TIERS[answer.tier]);
      ids.add(answer.id);
      for (const word of [answer.answer,...answer.aliases]) {
        assert.equal(matchAnswer(word,p.answers)?.id, answer.id, word);
      }
    }
  }
});

test('all 24 modern Greek names and symbols follow the alpha rule', () => {
  const names = 'άλφα βήτα γάμμα δέλτα έψιλον ζήτα ήτα θήτα γιώτα κάππα λάμδα μι νι ξι όμικρον πι ρο σίγμα ταυ ύψιλον φι χι ψι ωμέγα'.split(' ');
  const symbols = [...'αβγδεζηθικλμνξοπρστυφχψω'];
  const answers = pilot.prompts[6].answers;
  names.forEach((name,i) => {
    const expected = !normalize(name).includes('α');
    for (const word of [name, name.normalize('NFD'), symbols[i], symbols[i].toUpperCase()]) {
      assert.equal(!!matchAnswer(word,answers), expected, word);
    }
  });
  for (const bad of ['ς','ομέγα','σίγμ','μιλ','αε','εα','P','X','O','pi','π1','π🙂','π ή ξ','']) {
    assert.equal(matchAnswer(bad,answers), null, bad);
  }
});

test('accepts specified variants and rejects near-misses and out-of-scope facts', () => {
  for (const [round,good,bad] of [
    [0,'ΤΖΙΑ','Κέρος'],[0,'Κάτω Κουφονήσι','Ρήνεια'],[0,'Παλαιά Καμένη','Νέα Καμένη'],
    [1,'Ξίγαλο Σητείας','Κρασοτύρι Κω'],[1,'Κρητική γραβιέρα','γραβιέρα'],
    [2,'ΟΝΕΙΡΟ ΜΟΥ','Supergirl'],[2,'Σ’ αγαπώ','Ferto'],[2,'What They Say','Κλαυδία'],
    [3,'ΧΑΡΙΣΤΕΑΣ','Ότο Ρεχάγκελ'],[4,'Διαμαντιδησ','Σχορτσανίτης'],
    [5,'Ιερά Μονή Βατοπεδίου','Σκήτη Αγίας Άννας'],
  ]) {
    assert.ok(matchAnswer(good,pilot.prompts[round].answers),good);
    assert.equal(matchAnswer(bad,pilot.prompts[round].answers),null,bad);
  }
});
test('seven rounds are scored on server; retries cannot duplicate points; other browsers cannot read the run',async()=>{
  const s=service();let{body:game}=await s.call('/api/start',{});const id=game.runId;
  const correction=await s.call('/api/answer',{runId:id,round:0,answer:'Τζια'});assert.equal(correction.body.correction,'Κέα');
  const rejected=await s.call('/api/answer',{runId:id,round:0,answer:'zzzzzzzzzz'});assert.equal(rejected.body.rejected,true);
  for(let i=0;i<7;i++){
    const answer=pilot.prompts[i].answers.find(a=>a.tier==='krillion').answer;
    const result=await s.call('/api/answer',{runId:id,round:i,answer,confirm:true,score:99999});assert.equal(result.status,200);assert.ok(result.body.result.answerId);assert.equal(result.body.result.score,TIERS.krillion.score);game=result.body.state;
    const duplicate=await s.call('/api/answer',{runId:id,round:i,answer});assert.equal(duplicate.body.alreadyScored,true);assert.equal(duplicate.body.state.results.length,i+1);
    if(i<6){const n=await s.call('/api/next',{runId:id});assert.equal(n.body.round,i+1);}
  }
  assert.equal(game.score,700);assert.equal(game.completed,true);
  const same=await s.call('/api/start',{});assert.equal(same.body.runId,id);
  const review=await s.call('/api/review?run='+id);assert.equal(review.status,200);assert.equal(review.body.betterThan,null);assert.equal(review.body.population,0);
  const other=service(s.env.DB);const missing=await other.call('/api/state?run='+id);assert.equal(missing.status,404);
  const csrf=await s.call('/api/start',{}, {Origin:'https://evil.example'});assert.equal(csrf.status,403);
  s.env.DB.close();
});
test('review stays locked, pause is server-side and practice is separate',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{});
  assert.equal((await s.call('/api/review?run='+g.runId)).status,403);
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.ok(paused.body.pausedAt);
  const resumed=await s.call('/api/pause',{runId:g.runId,paused:false});assert.equal(resumed.body.pausedAt,null);assert.ok(resumed.body.roundStart>=g.roundStart);
  const practice=await s.call('/api/start',{practice:true});assert.notEqual(practice.body.runId,g.runId);assert.equal(practice.body.mode,'practice');
  s.env.DB.close();
});
test('expired server windows cannot score late answers or be revived by pausing',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{});
  s.env.LOCAL_DEVELOPMENT='false';
  await s.env.DB.prepare('UPDATE runs SET round_start=? WHERE id=?').bind(Date.now()-30000,g.runId).run();
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.equal(paused.body.pausedAt,null);
  const late=await s.call('/api/answer',{runId:g.runId,round:0,answer:'Μύκονος',confirm:true,timeout:true});
  assert.equal(late.body.result.score,0);assert.equal(late.body.state.round,1);s.env.DB.close();
});
test('the pilot homepage and edition expose only Greek gameplay and no answer sheet', async () => {
  const html=homePage();
  assert.ok(html.includes('<html lang="el">') && html.includes('Abyssos'));
  assert.ok(!html.includes('?lang=en') && !html.includes('krillion.io/api'));
  const s=service();
  const first=(await s.call('/api/today')).body;
  const second=(await s.call('/api/start',{})).body;
  assert.deepEqual(first.prompts,second.prompts);
  assert.deepEqual(first.prompts.map(p=>p.text),pilot.prompts.map(p=>p.text));
  assert.ok(first.prompts.every(p=>p.rule && !p.answers));
  assert.equal((await s.call('/api/admin/sync',{})).status,404);
  s.env.DB.close();
});
test('public docs GET and HEAD are readable UTF-8 and not SPA HTML',async()=>{
  const s=service();for(const path of Object.keys(documents()))for(const method of ['GET','HEAD']){const r=await worker.fetch(new Request('http://localhost:3051'+path,{method}),s.env,{});assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/text\/plain; charset=utf-8/);const body=await r.text();if(method==='HEAD')assert.equal(body,'');else{assert.ok(body.startsWith('# Abyssos'));assert.ok(!body.includes('<!doctype html>'));}}s.env.DB.close();
});

test('two players share the edition and an unfinished dive keeps its date at midnight', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-25T21:59:59Z') });
  const s = service();
  const peer = service(s.env.DB);
  const game = (await s.call('/api/start', {})).body;
  const second = (await peer.call('/api/start', {})).body;
  assert.notEqual(game.runId, second.runId);
  assert.deepEqual(game.prompts, second.prompts);
  assert.equal(game.date, '2026-10-25');
  t.mock.timers.tick(1000);
  const nextDay = (await s.call('/api/start', {})).body;
  assert.equal(nextDay.date, '2026-10-26');
  assert.equal(nextDay.dayNumber, game.dayNumber + 1);
  assert.notEqual(nextDay.runId, game.runId);
  const earlier = (await s.call('/api/state?run=' + game.runId)).body;
  assert.equal(earlier.date, game.date);
  assert.deepEqual(earlier.prompts, game.prompts);
  s.env.DB.close();
});
