import {readFileSync as read,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {nativePath,nativeBuild,nativeRecord} from './native-source.mjs';
import {records,hash,inboxToken} from './pilot-records.mjs';
import {exchange} from './pilot-exchange.mjs';
import {ideaAssistant} from './pilot-ai.mjs';
import {findings} from './pilot-findings.mjs';
import {loadConfig} from './instance.mjs';
export function pilotEndpoints({role,root,desk,projectView=false,example=false,project,test=false,peers=null,assistant=null,readEdition=null}){
 const helper=ideaAssistant(role==='ideas'?assistant:null);
 const files=new Map();
 for(const name of ['pilot.html','pilot.js','pilot.css','pilot-brief.js','pilot-detail.js','pilot-detail.css','pilot-common.js','pilot-text.js',...(role==='ideas'?['pilot-shelf.js','pilot-art.js','pilot-notes.js','pilot-workshop.js','pilot-companion.js','pilot-notebook.css','pilot-language.js','pilot-ideas.js','pilot-finder.js','pilot-topics.js','pilot-topics.css']:[])]){
  const ext=name.split('.').pop(),route=name==='pilot.html'?'/pilot':name==='pilot-motion.html'?'/review':'/'+name;
  files.set(route,[name,ext==='js'?'text/javascript':'text/'+ext]);
 }
 if(desk){
  files.set('/pilot-reader.js',['pilot-reader.js','text/javascript']);
  for(const a of desk.assets)files.set('/pose/'+a.id,['AnimationWB/desk/'+a.id+'.webp','image/webp']);
 }
 if(example&&role!=='ideas')files.set('/cover.png',[role==='blade'?'home/project.png':'home/play.png','image/png']);
 const info=(ctx)=>{
  const src=ctx.source();
  if(src.path!==project||src.writable||realpathSync(project)!==project)throw Error('项目目录或登记权限已变化，需重新核对。');
  if(role!=='ideas'&&src.adapter!=='html-demo')throw Error('请核对试玩来源');
  if(role==='ideas'&&(!src.own||src.adapter!=='brainstorm'))throw Error('讨论仅限原工作流。');
  return src;
 };
 return {role,files,destination(url,ctx){
  const path=url.searchParams.get('at');
  if(role==='ideas'&&path==='library')return '/pilot?tab=library';
  if(role==='ideas'&&['ideas','compare'].includes(path))return '/pilot?tab='+path;
  if(role==='ideas'&&path==='topics')return '/pilot?tab=topics';
  return '/pilot';
 },
 get(url,ctx){
  const op=url.searchParams.get('read'),s=info(ctx);
  if(op==='transfer-count'&&role!=='ideas'){
   const x=exchange(peers,role,root);return {count:x.items.length,available:x.available};
  }
  if(op==='transfer')return exchange(peers,role,root);
  if(op==='inbox-token'&&role==='blade')return inboxToken(root);
  if(role==='ideas'&&op==='materials')return {items:assistant?.materials?.()||[]};
  if(role==='ideas'&&op==='idea-status')return helper.status();
  if(role==='ideas'&&op==='idea-edition')return findings(readEdition,id=>nativeRecord(s,'session:'+id).rev);
  if(op==='feed')return records(root,role);
  if(desk&&op==='trace')return {rows:desk.reader.history};
  if(role!=='ideas'&&['pulse','about'].includes(op)){
   let build;
   try{build=nativeBuild(s);}catch(err){
    // An absent or invalid build blocks play, not access to registered documents.
    if(example)throw err;
   }
   const current=build?{id:build.id,hash:build.hash}:null;
   const serial=current?.hash??'no-verified-build';
   const facts={current,serial,first:example,known:!!current};
   return op==='pulse'?{serial}:{role,modules:loadConfig(root).modules,facts,example,projectView,...desk};
  }
  if(op==='about')return {role,modules:loadConfig(root).modules};
  throw Error('入口不存在。');
 },
 post(x,ctx){
  const s=info(ctx);
  if(role==='ideas'&&['idea-budget','idea-assist'].includes(x.action))return helper.perform(x);
  if(['share','withdraw','respond'].includes(x.action))return exchange(peers,role,root,x);
  return records(root,role,x,{...ctx,test,session:id=>{
   if(role!=='ideas'||!/^bs-\d{8}-\d{6}-[a-f0-9]{6}$/.test(id))throw Error('讨论未登记。');
   const d=nativeRecord(s,'session:'+id);
   return {id,hash:d.rev,title:d.title};
  },build:digest=>{
   const b=nativeBuild(s);
   if(b.hash!==digest)throw Error('试玩版本已变，请保留原记录并重开。');
   return {id:b.id,hash:b.hash};
  }});
 }};
}
