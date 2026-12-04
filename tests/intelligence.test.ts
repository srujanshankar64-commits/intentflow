import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptiveRank, expandedSearch, typoSuggestions, boundedDistance } from '../src/lib/search/intelligence';
import { demoCatalogue } from '../src/lib/search/catalogue';
import { Trie } from '../src/lib/search/trie';
import { parseLocalIntent, retrieveIntent } from '../src/lib/search/intent';
import { memoryQuerySchema, memoryPatchSchema } from '../src/lib/contracts';
test('selection signals reorder all matches without losing entries',()=>{
 const entries=new Trie(demoCatalogue).search('cam').entries;
 const last=entries.at(-1)!;
 const ranked=adaptiveRank(entries,[{entry_id:last.id,selections:10,last_selected:new Date().toISOString()}]);
 assert.equal(ranked[0].id,last.id);assert.deepEqual(new Set(ranked.map(e=>e.id)),new Set(entries.map(e=>e.id)));
 assert.deepEqual(adaptiveRank(entries,[]),entries);
});
test('approved synonyms only, with category isolation and immediate revocation',()=>{
 const trie=new Trie(demoCatalogue);
 const mapping={original_term:'trainers',proposed_synonym:'shoes',category:'shopping' as const,status:'pending'};
 assert.equal(expandedSearch(trie,demoCatalogue,'trainers',[mapping]).length,0);
 mapping.status='approved';assert.equal(expandedSearch(trie,demoCatalogue,'trainers',[mapping])[0].text,'Running shoes');
 assert.equal(expandedSearch(trie,demoCatalogue,'trainers',[mapping],'music').length,0);
 mapping.status='rejected';assert.equal(expandedSearch(trie,demoCatalogue,'trainers',[mapping]).length,0);
});
test('token discovery finds existing shoes and headphones while strict Trie remains strict',()=>{
 const trie=new Trie(demoCatalogue);
 assert.equal(trie.search('shoes').entries.length,0);
 assert.equal(expandedSearch(trie,demoCatalogue,'shoes',[])[0].text,'Running shoes');
 assert.equal(expandedSearch(trie,demoCatalogue,'headphones',[])[0].text,'Wireless headphones');
});
test('bounded typo recovery proposes but does not rewrite query',()=>{
 assert.ok(typoSuggestions('headphons',demoCatalogue).includes('headphones'));
 assert.deepEqual(typoSuggestions('xx',demoCatalogue),[]);
 assert.deepEqual(typoSuggestions('unknownthing',demoCatalogue),[]);
 assert.equal(boundedDistance('cat','cut',1),1);
 assert.equal(boundedDistance('cat','elephant',1),2);
});
test('local intent price filters retrieve only real priced records',()=>{
 for(const query of ['shoes under ₹2,000','affordable headphones']){
  const intent=parseLocalIntent(query)!; assert.equal(intent.maxPriceInr,2000);
  const results=retrieveIntent(demoCatalogue,intent);assert.ok(results.length);
  assert.ok(results.every(e=>e.priceInr!=null&&e.priceInr<=2000&&demoCatalogue.some(d=>d.id===e.id)));
 }
 assert.equal(retrieveIntent(demoCatalogue,parseLocalIntent('shoes under 100')!).length,0);
 assert.ok(retrieveIntent(demoCatalogue,parseLocalIntent('something suitable for travelling')!).length);
 assert.equal(parseLocalIntent('chicken biryani')?.category,'food');
 assert.equal(parseLocalIntent('calm acoustic music')?.category,'music');
 assert.equal(parseLocalIntent('a completely unknown request'),null);
});
test('memory filters reject cross-category destinations and patches validate conflicts',()=>{
 assert.equal(memoryQuerySchema.safeParse({category:'food',destinationPlatform:'spotify'}).success,false);
 assert.equal(memoryQuerySchema.safeParse({category:'music',destinationPlatform:'spotify',enabled:'true',prefix:'jazz'}).success,true);
 assert.equal(memoryPatchSchema.safeParse({}).success,false);
 assert.equal(memoryPatchSchema.safeParse({term:'new',expectedUpdatedAt:new Date().toISOString()}).success,true);
});
