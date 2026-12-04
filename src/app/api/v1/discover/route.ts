import { api, preflight } from "@/lib/api/handler";
import { z } from "zod";
import { searchQuerySchema, categorySchema } from "@/lib/contracts";
import { catalogue } from "@/lib/db/catalogue";
import { requireUser } from "@/lib/db/server";
import { adaptiveRank, expandedSearch, typoSuggestions, type Mapping, type Signal } from "@/lib/search/intelligence";
import { AppError } from "@/lib/api/errors";
export const GET=api(async request=>{
 const input=searchQuerySchema.extend({category:categorySchema.optional(),personal:z.enum(['true','false']).default('false')}).parse(Object.fromEntries(new URL(request.url).searchParams));
 const index=await catalogue(); let mappings:Mapping[]=[];let signals:Signal[]=[];
 if(input.personal==='true') {
  const {db}=await requireUser(request);
  const [synonyms,activity]=await Promise.all([db.from('synonym_suggestions').select('original_term,proposed_synonym,category,status').eq('status','approved').not('category','is',null).limit(1000),db.rpc('intentflow_ranking_signals')]);
  if(synonyms.error||activity.error)throw new AppError('DATABASE_ERROR','Personal search data could not be loaded.',503);
  mappings=synonyms.data as Mapping[];signals=activity.data as Signal[];
 }
 const start=performance.now();
 const matches=adaptiveRank(expandedSearch(index.trie,index.entries,input.prefix,mappings,input.category),signals);
 const results=matches.slice(input.offset,input.offset+input.limit);
 return Response.json({version:'1',prefix:input.prefix,results,totalMatches:matches.length,returned:results.length,offset:input.offset,limit:input.limit,nextOffset:input.offset+input.limit<matches.length?input.offset+input.limit:null,corrections:matches.length?[]:typoSuggestions(input.prefix,index.entries.filter(e=>!input.category||e.category===input.category)),metadata:{method:'discovery',source:index.source,durationMs:performance.now()-start,ranking:input.personal==='true'?'personal-selection-signals':'seed-popularity',synonymScope:'owner-approved',datasetSize:index.entries.length}});
});
export const OPTIONS=preflight;
