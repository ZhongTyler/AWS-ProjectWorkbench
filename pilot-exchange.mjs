// Explicit local handoffs between the live trials. Text lives only at the sender.
// Neither a target project nor a destination URL can be supplied by an HTTP client.
import {realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {loadConfig,catalog} from './instance.mjs';
import {connect,read,save,Problem} from './store.mjs';
import {registeredWorkspaceSources} from './workspace-registry.mjs';
import {checkEnabled,text,key,hash} from './pilot-records.mjs';
const labels={blade:'雾港信号',wind:'夜间邮局'};
const requireIt=(x,msg='交接范围已变化，请重新查看。')=>{if(!x)throw new Problem(409,msg);};
const seq=x=>Number.isSafeInteger(x)&&x>=0;
const own=(obj,k)=>typeof k==='string'&&Object.hasOwn(obj,k);
const prefix='p2-ideas-brief-';
const uid=(id,owner,target)=>prefix+hash(JSON.stringify([id,owner,target])).slice(0,42);
const responseId=(role,id,rev)=>'p2-'+role+'-received-'+hash(JSON.stringify([id,rev])).slice(0,42);
const actions=['received','try','hold'];
const incoming='项目当前无法接收这条摘录。原讨论和未提交的笔记仍保留在本机。';
export function livePeer(root,role,project){
 const conf=loadConfig(root);
 return Object.freeze({role,root:realpathSync(root),project,projectId:conf.projectId});
}
function check(peer){
 requireIt(peer);
 const {root,role,project,projectId}=peer;
 const conf=loadConfig(root),sources=registeredWorkspaceSources(root).sources;
 requireIt(realpathSync(root)===root&&conf.projectId===projectId&&!conf.demo);
 const data=join(root,'project-data'),file=join(data,'workbench.sqlite');
 requireIt(realpathSync(data)===data&&lstatSync(data).isDirectory()&&lstatSync(file).isFile());
 const source=sources[0],isSender=role==='ideas';
 requireIt(sources.length===1&&!source.writable&&resolve(root,source.path)===project&&realpathSync(project)===project&&
   (isSender?source.own&&source.adapter==='brainstorm':own(labels,role)&&source.adapter==='html-demo'));
 const enabled=isSender?['sessions','ideas','decisions','links']:['links'];
 requireIt(enabled.every(k=>conf.modules.includes(k)));
 return peer;
}
function using(peer,write,fn){
 check(peer);if(write)checkEnabled(peer.root,['links']);
 const db=connect(peer.root,false,!write);
 try{
  db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  requireIt(db.prepare('SELECT project_id FROM installation_origin').get()?.project_id===peer.projectId);
  const data=fn(db);
  db.exec('COMMIT');return data;
 }finally{if(db.isTransaction)db.exec('ROLLBACK');db.close();}
}
function request(db,actor,input,fn){
 const token='peer:'+actor.role+':'+key(input.request);
 const digest=hash(JSON.stringify([actor.projectId,input]));
 const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(token);
 if(prior){requireIt(prior.digest===digest,'重试内容不一致，请核对上次结果。');return JSON.parse(prior.result);}
 const r=fn(),out={id:r.id,rev:r.rev};
 db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(token,digest,JSON.stringify(out));
 return out;
}
function share(row,from,to){
 if(!row||row.kind!=='links'||!row.id.startsWith(prefix)||row.refs?.length!==1)return null;
 const v=JSON.parse(row.note),choice=row.refs[0];
 if(v?.format!==1||v.origin!==from.projectId||!own(labels,v.to)||uid(choice.id,v.origin,v.project)!==row.id||
   !choice.id.startsWith('p2-ideas-choice-')||!seq(choice.rev))return null;
 if(to&&(v.to!==to.role||v.project!==to.projectId))return null;
 const publicFields={id:row.id,rev:row.rev,at:v.at,active:v.active===true};
 if(v.active===true)publicFields.excerpt=text(v.excerpt,800);
 return to?publicFields:{...publicFields,to:v.to,project:v.project,choice:choice.id,choiceRev:choice.rev};
}
function listBriefs(db,from,to){
 return db.prepare("SELECT id FROM records WHERE kind='links' AND id GLOB 'p2-ideas-brief-*' ORDER BY rowid DESC").all()
 .map(p=>share(read(db,p.id),from,to)).filter(x=>x&&(!to||x.active)).sort((a,b)=>b.at.localeCompare(a.at));
}
function reply(db,role,x){
 const row=read(db,responseId(role,x.id,x.rev));
 if(!row)return null;
 const v=JSON.parse(row.note);
 requireIt(row.kind==='links'&&v.brief===x.id&&v.rev===x.rev&&actions.includes(v.status));
 return {rev:row.rev,status:v.status,at:v.at};
}
function readExchange(peers,peer,from){
 if(peer.role==='ideas'){
  const out=using(from,false,db=>listBriefs(db,from));
  const destinations=[];
  for(const [role,label] of Object.entries(labels)){
   const target=peers.get(role);
   if(!target)continue;
   try{
    using(target,false,db=>{
     for(const item of out.filter(x=>x.to===role&&x.project===target.projectId&&x.active))item.reply=reply(db,role,item);
    });
    destinations.push({role,label,project:target.projectId});
   }catch{}
  }
  return {destinations,items:out};
 }
 if(!from)return {available:false,items:[]};
 return using(from,false,source=>using(peer,false,db=>({available:true,items:listBriefs(source,from,peer).map(row=>({...row,reply:reply(db,peer.role,row)}))})));
}
function outgoing(peers,peer,input){
 return using(peer,true,db=>request(db,peer,input,()=>{
  const withdrawing=input.action==='withdraw';
  const choice=read(db,input.choice);
  requireIt(choice?.kind==='decisions'&&choice.id.startsWith('p2-ideas-choice-')&&choice.rev===input.choiceRev);
  const decision=JSON.parse(choice.note);
  const mix=decision.chosen==='blend'&&decision.combined;
  const joined=mix&&read(db,mix.id,mix.rev);
  const derived=joined?.kind==='ideas'&&joined.id.startsWith('p2-ideas-mix-')&&JSON.stringify(joined.refs.slice(1))===JSON.stringify(choice.refs);
  requireIt(derived||decision.chosen!=='later'&&choice.refs.some(r=>r.id===decision.chosen),'请先明确选择，再分享摘录。');
  const target=input.to;
  requireIt(own(labels,target)&&typeof input.project==='string'&&input.project.length<120);
  if(!withdrawing){
   const dest=check(peers.get(target));
   requireIt(dest.projectId===input.project&&dest.role===target&&input.confirmed===true,incoming);
   using(dest,false,()=>true);
  }
  const id=uid(choice.id,peer.projectId,input.project),old=read(db,id),existing=share(old,peer);
  requireIt(seq(input.expected)&&(old?.rev||0)===input.expected&&(!old||existing?.to===target));
  if(withdrawing)requireIt(existing?.active);
  else requireIt(!existing?.active,'该项目已有这条摘录，请先收回旧版。');
  const note={format:1,origin:peer.projectId,to:target,project:input.project,at:new Date().toISOString(),active:!withdrawing};
  if(!withdrawing)note.excerpt=text(input.excerpt,800);
  return save(db,catalog,{id,kind:'links',expected:input.expected,requestId:'brief-'+input.request,
   patch:{title:'本地摘录 · '+labels[target],note:JSON.stringify(note),refs:[{id:choice.id,rev:choice.rev}]}});
 }));
}
function acknowledge(peer,from,input){
 requireIt(typeof input.id==='string'&&input.id.startsWith(prefix)&&seq(input.rev)&&seq(input.expected)&&actions.includes(input.status));
 // Keep the publisher snapshot open for the entire write. A revoked, reissued or
 // reassigned excerpt cannot be acknowledged using its previous revision.
 return using(from,false,src=>{
  const row=share(read(src,input.id),from,peer);
  requireIt(row?.active&&row.rev===input.rev,'这条摘录已收回或换版。');
  return using(peer,true,db=>request(db,peer,input,()=>{
   const prior=reply(db,peer.role,row);
   requireIt((prior?.rev||0)===input.expected);
   const note={brief:row.id,rev:row.rev,status:input.status,at:new Date().toISOString()};
   return save(db,catalog,{id:responseId(peer.role,row.id,row.rev),kind:'links',requestId:'brief-receipt-'+input.request,expected:input.expected,
    patch:{title:'项目摘录处理记录',note:JSON.stringify(note)}});
  }));
 });
}
export function exchange(peers,role,root,input=null){
 const peer=peers?.get(role),from=peers?.get('ideas');
 if(!peer&&!input)return {available:false,destinations:[],items:[]};
 try{
  requireIt(peer?.root===realpathSync(root)&&peer?.role===role);
  if(!input)return readExchange(peers,peer,from);
  if(role==='ideas'&&['share','withdraw'].includes(input.action))return outgoing(peers,peer,input);
  if(own(labels,role)&&input.action==='respond'&&from)return acknowledge(peer,from,input);
 }catch(e){
  if(e instanceof Problem)throw e;
  throw new Problem(409,incoming);
 }
 throw new Problem(400,'此处不能执行该操作。');
}
