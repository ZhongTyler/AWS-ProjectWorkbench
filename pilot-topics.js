// The feed is append-only for ideas. Revisions share a shelf entry; new directions do not.
import {fold,makeIndex} from './pilot-finder.js';
export const ref=x=>({id:x.id,rev:x.rev});
// n includes the ellipsis. Never leave half a surrogate pair in the preview.
export function clip(s,n){
 if(!s||s.length<=n)return s||'';
 if(n<1)return '';
 return s.slice(0,n-1).replace(/[\uD800-\uDBFF]$/,'')+'…';
}
export function searchSamples(rows){
 const top=rows.slice(0,24);
 // Leave room in the bounded transport for UTF-8, the question and JSON.
 const limit=Math.min(1200,Math.floor(19600/Math.max(top.length,1)));
 return top.map(row=>({...row,text:clip(row.text,limit)}));
}
export const note=x=>x?.data??{};
export const same=(a,b)=>a?.length===b?.length&&a?.every((x,i)=>x.id===b[i].id&&x.rev===b[i].rev);
export const isText=(txt,q)=>fold(txt).includes(fold(q));
export function notebook(feed,runs,edition){
 const items=feed.items.map(x=>{let data;try{data=JSON.parse(x.note)}catch{}return {...x,data:data||{}};});
 const byPrefix=k=>items.filter(x=>x.id.startsWith('p2-ideas-'+k+'-'));
 const entries=new Map(items.filter(x=>x.kind==='ideas').map(x=>[x.id,x]));
 const star=new Map(byPrefix('star').map(x=>[x.data.target,x]));
 const stars=id=>star.get(id)?.data?.active===true;
 const moves=new Map(byPrefix('group').map(x=>[x.refs[0]?.id,x]));
 const choices=byPrefix('choice').sort(latest);
 const drafts=byPrefix('compare').filter(x=>!note(x).closed).sort(latest);
 function latest(x,y){return (y.data.at||y.data.created||'').localeCompare(x.data.at||x.data.created||'')||y.id.localeCompare(x.id);}
 const families=new Map(),all=[...entries.values()].sort(latest);
 for(const x of all){
  const p=x.refs?.[1],kind=x.data.origin;
  x.parent=p&&(!kind||kind==='revision')?entries.get(p.id):null;
  x.via=kind==='branch'?p?.id:null;
  x.info=moves.get(x.id)?.data.info||x.data.info;
  x.label=x.info?.title||x.title;
  x.topic=moves.get(x.id)?.data.question??x.data.question??'';
  x.moveRev=moves.get(x.id)?.rev??0;
  x.search=[x.label,x.data.text,x.topic,x.info?.tags?.join(' '),x.info?.question,x.data.source?.title].filter(Boolean).join(' ');
 }
 for(const x of all){
  let ancestor=x;
  const seen=new Set();
  while(ancestor.parent&&!seen.has(ancestor.id)){seen.add(ancestor.id);ancestor=ancestor.parent;}
  x.root=ancestor.id;
  if(!families.has(x.root))families.set(x.root,[]);
  families.get(x.root).push(x);
 }
 const archived=new Map(byPrefix('archive').map(x=>[x.data.target,x]));
 const top=all.filter(x=>x===families.get(x.root)?.[0]);
 for(const x of all)x.archived=!!archived.get(x.root)?.data.active;
 const latestOnly=top.filter(x=>!x.archived),history=top.filter(x=>x.archived);
 const groups=new Map();
 for(const x of latestOnly){
  if(!groups.has(x.topic))groups.set(x.topic,[]);
  groups.get(x.topic).push(x);
 }
 const cards=new Map((edition?.cards||[]).map(x=>[x.id,x]));
 const results=[...runs].sort((a,b)=>b.id.localeCompare(a.id)).map(r=>{
  const c=cards.get(r.id),row={title:r.title,art:'note',kind:'讨论',stage:'pending',...c,id:r.id,raw:r.title};
  row.search=[row.raw,row.title,row.kind,row.line,row.scene,row.agreed,row.later,row.question,row.via].filter(Boolean).join(' ');
  return row;
 });
 const index=makeIndex([...latestOnly.map(x=>({id:x.id,text:x.data.text,topic:x.topic,updated:x.data.created,item:x})),
  ...results.filter(r=>r.rev).map(r=>({id:r.id,text:r.title+' '+r.line+' '+r.agreed,topic:r.kind,updated:r.id.slice(3,11),result:r}))]);
 return {archived,history,entries,star,stars,choices,drafts,all,latestOnly,families,groups,results,index};
}
