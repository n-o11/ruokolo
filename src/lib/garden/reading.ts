import {weekAt} from '../domain/periods';
import {shiftLocalDate,type LocalDate} from '../domain/local-date';
import type {KnowledgeArticle} from './knowledge';

export type WeekStart=0|5|6;
export interface ReadingProgress {
 offeredIds:string[];
 currentId:string;
 lastOfferedDate:LocalDate;
 windowStart:LocalDate;
 nextUnlockDate:LocalDate;
 weekStart:WeekStart;
}
export function nextKnowledgeWeek(today:LocalDate,weekStart:WeekStart){return shiftLocalDate(weekAt(today,0,weekStart).start,7);}

// Compare local calendar dates, never elapsed hours: DST and year boundaries
// follow the same week windows as the journal. Only an explicit opening advances.
export function offerKnowledge(articles:KnowledgeArticle[],saved:ReadingProgress|undefined,today:LocalDate,weekStart:WeekStart):ReadingProgress|undefined {
 if(!articles.length)return saved;
 if(!saved)return {offeredIds:[articles[0].id],currentId:articles[0].id,lastOfferedDate:today,windowStart:weekAt(today,0,weekStart).start,nextUnlockDate:nextKnowledgeWeek(today,weekStart),weekStart};
 if(saved.weekStart!==weekStart)return {...saved,weekStart,nextUnlockDate:nextKnowledgeWeek(today>saved.lastOfferedDate?today:saved.lastOfferedDate,weekStart)};
 if(today<saved.nextUnlockDate||today<=saved.lastOfferedDate)return saved;
 const next=articles.find(article=>!saved.offeredIds.includes(article.id));
 if(!next)return saved;
 return {...saved,offeredIds:[...new Set([...saved.offeredIds,next.id])],currentId:next.id,lastOfferedDate:today,windowStart:weekAt(today,0,weekStart).start,nextUnlockDate:nextKnowledgeWeek(today,weekStart)};
}
