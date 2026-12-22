// All matching stays inside the private workflow. A shared term is a navigation aid.
const skip=new Set('一个 一些 不是 使用 这样 如果 如何 这个 可以 什么 为什么 以及 进行 我们 是否 有没有 的时候 时候 不能 需要 就是 还是 之后 然后 怎么 能够 通过 还有 因为 起来 一下 这里 时候 到了 方案 可能 比较 之前'.split(' '));
export const fold=s=>String(s??'').normalize('NFKC').toLocaleLowerCase().trim();
export function tokens(s){
 const out=new Set();
 for(const part of fold(s).match(/[\p{Script=Han}]+|[a-z0-9][a-z0-9._-]*/gu)||[]){
  if(/^[a-z0-9]/.test(part)){if(part.length>1)out.add(part);continue;}
  for(let i=0;i<part.length-1;i++){
   const t=part.slice(i,i+2);
   if(!skip.has(t)&&!/[的了要在和就来它有吗想会我你让也把着这后给去过最一]/.test(t))out.add(t);
  }
 }
 return out;
}
export function makeIndex(records){
 const postings=new Map(),byId=new Map();
 for(const record of records){
  byId.set(record.id,record);
  for(const t of tokens(record.text+' '+record.topic)){
   if(!postings.has(t))postings.set(t,[]);
   postings.get(t).push(record.id);
  }
 }
 return (query,exclude='',limit=3)=>{
  const q=fold(query);if(!q)return [];
  const hits=new Map();
  for(const word of tokens(q)){
   const ids=postings.get(word)||[];
   const w=1+Math.log((1+records.length)/(1+ids.length));
   for(const id of ids){
    if(id===exclude)continue;
    if(!hits.has(id))hits.set(id,{row:byId.get(id),words:[],score:0});
    const x=hits.get(id);x.words.push(word);x.score+=w;
   }
  }
  for(const row of records){
   if(row.id===exclude)continue;
   if(fold(row.text)===q)hits.set(row.id,{row,words:[],exact:true,score:Infinity});
  }
  return [...hits.values()].sort((a,b)=>b.score-a.score||b.row.updated.localeCompare(a.row.updated)||a.row.id.localeCompare(b.row.id)).slice(0,limit);
 };
}
