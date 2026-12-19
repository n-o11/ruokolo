import packet from './forest-knowledge.json' with {type:'json'};
import {companions,type CompanionId} from './config';
export type Bilingual={en:string;de:string};
export interface KnowledgeArticle {id:string;title:Bilingual;body:Bilingual;references?:{name:string;url:string}[];}
// Add approved packets for other worlds here; article IDs and order remain editorial data.
const packets=[packet];
export const knowledge=Object.fromEntries(companions.map(({id})=>[id,packets.flatMap(p=>p.articles.filter(a=>a.companion===id).sort((a,b)=>a.order-b.order).map(a=>({id:a.id,title:{en:a.en.title,de:a.de.title},body:{en:a.en.body,de:a.de.body},references:a.sources.map(key=>{const s=p.sources[key as keyof typeof p.sources];return {name:s.title,url:s.url};})})))])) as Record<CompanionId,KnowledgeArticle[]>;
