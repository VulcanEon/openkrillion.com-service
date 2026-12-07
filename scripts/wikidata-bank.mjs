// Build an original question bank from Wikidata (CC0 data).
//
//   node scripts/wikidata-bank.mjs                # all specs -> src/bank.mjs
//   node scripts/wikidata-bank.mjs --only q1,q4   # just some specs
//   node scripts/wikidata-bank.mjs --out other.mjs
//
// Each spec is a "Name a ___" prompt plus a SPARQL pattern that binds ?item
// (and optional extra variables). Every matching item becomes an accepted
// answer. Rarity is estimated from Wikipedia sitelink counts: an item with
// articles in 200 languages is "plankton", one with 8 is a "deepcut".
// The tooclever tier is a human judgement and is never assigned here.
//
// Check the printed top and bottom answers for each prompt before you use it:
// QIDs can drift and some queries pull in edge cases.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { normalize } from '../public/rules.mjs';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'trivia-bank-builder/0.1 (offline question generation)';

// Hand-written aliases for names Wikidata does not list (answer label -> extra aliases).
export const ALIAS_OVERRIDES = {
  "People's Republic of China": ['China', 'PRC'],
  'São Tomé and Príncipe': ['Sao Tome'],
};

export const SPECS = [
  {
    id: 'country-ends-e',
    text: 'Name a country whose English name ends in the letter E',
    where: '?item wdt:P31 wd:Q3624078 . FILTER NOT EXISTS { ?item wdt:P576 ?ended }', // current sovereign states
    keep: row => /e$/i.test(row.label),
  },
  {
    id: 'element-one-letter',
    text: 'Name a chemical element whose symbol is one letter',
    select: '?symbol',
    where: '?item wdt:P31 wd:Q11344 ; wdt:P1086 ?z ; wdt:P246 ?symbol . FILTER(STRLEN(?symbol) = 1)',
    aliases: row => [row.symbol],
    clean: label => label[0].toUpperCase() + label.slice(1), // labels are lowercase
  },
  {
    id: 'capital-starts-b',
    text: 'Name a country whose capital city starts with B',
    select: '?capital',
    where: '?item wdt:P31 wd:Q3624078 ; wdt:P36 ?cap . FILTER NOT EXISTS { ?item wdt:P576 ?ended } FILTER NOT EXISTS { ?item p:P36 [ ps:P36 ?cap ; pq:P582 ?until ] } ?cap rdfs:label ?capital . FILTER(LANG(?capital) IN ("en", "mul") && STRSTARTS(?capital, "B"))',
  },
  {
    id: 'us-state-capital',
    text: 'Name a U.S. state capital',
    where: '?state wdt:P31 wd:Q35657 ; wdt:P36 ?item .',
    clean: label => label.replace(/,.*$/, ''), // "Salem, Oregon" -> "Salem"
  },
  {
    id: 'africa-country',
    text: 'Name a country in Africa',
    where: '?item wdt:P31 wd:Q3624078 ; wdt:P30 wd:Q15 . FILTER NOT EXISTS { ?item wdt:P576 ?ended }',
  },
  {
    id: 'german-river',
    text: 'Name a river that flows through Germany',
    where: '?item wdt:P31 wd:Q4022 ; wdt:P17 wd:Q183 .',
    minSitelinks: 10,
    aliasLangs: ['de'], // accept "Rhein", "Donau", ...
  },
  {
    id: 'painter',
    text: 'Name a famous painter',
    // Occupation alone lets in hobbyists, so require a notable work that is a painting.
    where: '?item wdt:P106 wd:Q1028181 ; wdt:P31 wd:Q5 . FILTER EXISTS { ?item wdt:P800 ?work . ?work wdt:P31 wd:Q3305213 }',
    minSitelinks: 40,
  },
  {
    id: 'best-picture',
    text: 'Name a film that won the Academy Award for Best Picture',
    // p:/ps: reads every statement; wdt: would skip winners whose award is not the best-ranked statement.
    where: '?item p:P166/ps:P166 wd:Q102427 . FILTER EXISTS { ?item wdt:P31/wdt:P279* wd:Q11424 }', // films only
  },
];

export function buildQuery(spec) {
  const extra = spec.select || '';
  const langs = ['en', 'mul', ...(spec.aliasLangs || [])].map(l => `"${l}"`).join(', ');
  const floor = spec.minSitelinks ? `FILTER(?sitelinks >= ${spec.minSitelinks})` : '';
  return `SELECT ?item ?label ?sitelinks ${extra} (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) WHERE {
  ${spec.where}
  ?item wikibase:sitelinks ?sitelinks . ${floor}
  # Many names now live only under the language-neutral "mul" label, so fall back to it.
  OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }
  BIND(COALESCE(?en, ?mul) AS ?label) FILTER(BOUND(?label))
  OPTIONAL { ?item ${spec.aliasLangs ? 'rdfs:label|skos:altLabel' : 'skos:altLabel'} ?alias . FILTER(LANG(?alias) IN (${langs})) }
} GROUP BY ?item ?label ?sitelinks ${extra}`;
}

async function runQuery(query, attempt = 1) {
  const res = await fetch(`${ENDPOINT}?format=json&query=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/sparql-results+json' },
    signal: AbortSignal.timeout(65000),
  });
  if ([429, 502, 503, 504].includes(res.status) && attempt < 4) {
    const wait = (Number(res.headers.get('retry-after')) || 10 * attempt) * 1000;
    console.log(`  Wikidata busy (HTTP ${res.status}), retrying in ${wait / 1000}s`);
    await new Promise(r => setTimeout(r, wait));
    return runQuery(query, attempt + 1);
  }
  if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).results.bindings.map(b =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}

// Turn raw SPARQL rows into one prompt with tiered answers.
export function buildPrompt(spec, rows, { limit = 150 } = {}) {
  const byItem = new Map();
  for (const row of rows) {
    const label = (spec.clean || (s => s))(row.label).trim();
    if (!label || (spec.keep && !spec.keep({ ...row, label }))) continue;
    const prev = byItem.get(row.item);
    const aliases = [...(prev?.aliases || []), ...(row.aliases ? row.aliases.split('|') : []), ...(spec.aliases?.(row) || []), ...(ALIAS_OVERRIDES[label] || [])];
    byItem.set(row.item, { label, sitelinks: Math.max(Number(row.sitelinks) || 0, prev?.sitelinks || 0), aliases });
  }
  // Two items with the same name (e.g. two rivers called Ems): keep the better known.
  const byName = new Map();
  for (const it of byItem.values()) {
    const key = normalize(it.label);
    if (!byName.has(key) || byName.get(key).sitelinks < it.sitelinks) byName.set(key, it);
  }
  const items = [...byName.values()].sort((a, b) => b.sitelinks - a.sitelinks).slice(0, limit);
  const n = items.length;
  const gem = n >= 5 ? Math.floor(0.9 * (n - 1)) : -1;
  const answers = items.map((it, i) => {
    const r = i / n;
    const tier = i === gem ? 'krillion' : r < 0.15 ? 'plankton' : r < 0.45 ? 'schooler' : r < 0.75 ? 'rare' : 'deepcut';
    const own = normalize(it.label);
    const seen = new Set([own]);
    const aliases = it.aliases.filter(a => {
      const k = normalize(a);
      if (!k || a.length > 40 || seen.has(k) || byName.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { answer: it.label, tier, ...(aliases.length ? { aliases } : {}), sitelinks: it.sitelinks };
  });
  return { id: spec.id, text: spec.text, answers };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const only = opt('--only')?.split(',');
  const out = opt('--out') || 'src/bank.mjs';
  const specs = only ? SPECS.filter(s => only.includes(s.id)) : SPECS;
  const prompts = [];
  for (const spec of specs) {
    try {
      const prompt = buildPrompt(spec, await runQuery(buildQuery(spec)));
      const a = prompt.answers;
      console.log(`\n${spec.id}: ${a.length} answers`);
      if (a.length < 5) console.log('  WARNING: fewer than 5 answers; check the query');
      console.log('  top:    ' + a.slice(0, 4).map(x => `${x.answer} (${x.sitelinks})`).join(', '));
      console.log('  bottom: ' + a.slice(-4).map(x => `${x.answer} (${x.sitelinks})`).join(', '));
      console.log('  gem:    ' + (a.find(x => x.tier === 'krillion')?.answer ?? 'none'));
      prompts.push(prompt);
    } catch (err) {
      console.error(`\n${spec.id}: FAILED ${err.message}`);
    }
    await new Promise(r => setTimeout(r, 1500)); // be polite to the public endpoint
  }
  const bank = { source: 'Generated from Wikidata (CC0)', generatedAt: new Date().toISOString(), prompts };
  await writeFile(out, `// Generated by scripts/wikidata-bank.mjs. Review before use.\nexport const BANK = ${JSON.stringify(bank, null, 2)};\n`);
  console.log(`\nWrote ${prompts.length} prompts to ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
