// The workbench's existing record store owns local drafts and review receipts.
// Native projects stay read-only. Only the existing owner CLI can receive and return work.
import {checkStamp} from './animation-clock.mjs';
import {moduleCanWrite} from './extensions.mjs';
import {createHash} from 'node:crypto';
import {connect,save,read,list} from './store.mjs';
import {catalog,loadConfig} from './instance.mjs';
import {feedbackInbox,workspaceFeedback,verifyFeedback,feedbackDetails} from './workspace-feedback.mjs';
export const hash=x=>createHash('sha256').update(x).digest('hex');
const requireValue=(ok,why)=>{if(!ok)throw Error(why);};
const finite=x=>Number.isFinite(x)&&Math.abs(x)<1e5;
export function text(x,n=2000,empty=false){
 requireValue(typeof x==='string'&&(empty||x.trim())&&x.length<=n,'请输入有效文字，最多 '+n+' 字。');return x;
}
export function key(x){
 requireValue(typeof x==='string'&&/^[a-z0-9-]{8,80}$/i.test(x),'请重新打开这条记录。');return x;
}
function ref(it){return {id:it.id,rev:it.rev};}
export function sceneIdentity(b,ctx){
 requireValue(b?.format==='project-motion-observation-v1'&&typeof b.asset_id==='string','没有找到这次观察的动作配置。');
 checkStamp(b);
 const {contract:c,binding,asset}=ctx.selectedBinding(b.asset_id);
 requireValue(b.asset_id===asset.id&&b.binding===binding&&b.revision===c.revision&&Object.entries(c.files).every(([id,f])=>b.files?.[id]===f.sha256),'动作已换版，请核对原稿和当前版本。');
 const type=c.types.find(a=>a.id===b.type);
 requireValue(type&&b.params&&typeof b.params==='object'&&!Array.isArray(b.params),'动作或参数已失效。');
 const ids=new Set(type.fields.map(f=>f.id));
 requireValue(Object.keys(b.params).every(k=>ids.has(k)),'这组动作包含未知参数。');
 for(const f of type.fields){
  const v=Object.hasOwn(b.params,f.id)?b.params[f.id]:f.default;
  requireValue(f.type==='select'?f.options.some(o=>o.value===v):f.type==='boolean'?typeof v==='boolean':finite(v)&&v>=f.min&&v<=f.max,'请检查'+f.label);
 }
 requireValue(finite(b.time)&&b.time>=0&&b.time<=120&&[.25,.5,1].includes(b.rate)&&['front','side','combat'].includes(b.view),'播放时间、速度或镜头无效。');
 for(const k of ['position','target'])requireValue(Array.isArray(b.camera?.[k])&&b.camera[k].length===3&&b.camera[k].every(v=>finite(v)&&Math.abs(v)<100),'镜头超出范围。');
 requireValue(JSON.stringify(b).length<23000,'观察配置过大。');
 return asset.label+' / '+type.label+' / '+b.time.toFixed(3)+' 秒';
}
export function attachment(db,task){
 const artifact=task?.artifact;
 if(!artifact)return null;
 const data=db.prepare('SELECT bytes FROM attachments WHERE hash=?').get(artifact.hash);
 if(!data||hash(data.bytes)!==artifact.hash)throw Error('原文件已改变，请保留意见并核对交付。');
 const v=JSON.parse(Buffer.from(data.bytes).toString('utf8'));
 return v.basis??v;
}
function reviewToken(db){
 // A single query lets the visible review page detect change without re-reading
 // all attachments. Route remains bound to the same authenticated local project.
 return hash(JSON.stringify(db.prepare("SELECT id,rev FROM records WHERE id GLOB 'p2-blade-review-*' OR id GLOB 'p2-blade-task-*' ORDER BY id").all()));
}
export function inboxToken(root){
 const db=connect(root,false,true);
 try{return {token:reviewToken(db)};}finally{db.close();}
}
function journal(db,role){
 const items=list(db).filter(x=>x.id.startsWith('p2-'+role+'-')&&!['tasks','reviews'].includes(x.kind));
 const reviews=role==='ideas'?[]:feedbackInbox(db).filter(x=>x.review.id.startsWith('p2-'+role+'-')).map(x=>{
  const note=feedbackDetails(x.review),delivery=x.handling?.returned;
  let basis,result,error;
  try{basis=attachment(db,x.basis);if(delivery)result=attachment(db,read(db,delivery.task.id,delivery.task.rev));}catch{error='现场文件暂时无法读取，请核对原交付。';}
  const trail=db.prepare('SELECT data FROM history WHERE id=? ORDER BY rev').all(x.review.id).flatMap(row=>{
   const step=feedbackDetails(JSON.parse(row.data))?.handling;
   if(!step)return [];
   const delivery=step.returned,verified=step.verified;
   if(verified)return [{kind:'verified',at:verified.at,choice:verified.choice,note:verified.note,hash:verified.artifact}];
   if(delivery)return [{kind:'returned',at:delivery.at,summary:delivery.summary,hash:delivery.artifact}];
   return [{kind:'received',at:step.receivedAt}];
  });
  return {trail,draft:x.basis.refs?.[0]?.id,id:x.review.id,rev:x.review.rev,task:x.task.id,taskRev:x.task.rev,title:x.basis.title,
   original:note.text,source:note.reviewSource,phase:x.phase,created:x.createdAt,round:x.handling?.round||1,actor:x.handling?.actor,
   summary:delivery?.summary,hash:delivery?.artifact,verifiable:x.verifiable,verified:x.handling?.verified,basis,result,error};
 });
 return role==='blade'?{items,reviews,token:reviewToken(db)}:{items,reviews};
}
export function checkEnabled(root,required){
 const config=loadConfig(root);
 requireValue(required.every(k=>config.modules.includes(k)&&moduleCanWrite(config,k)),'本项目未启用这项操作。已存内容仍可查阅。');
}
function apply(root,db,role,input,ctx){
 const prefix='p2-'+role+'-',rid=key(input.request),requestId=prefix+rid;
 const put=(suffix,kind,patch,expected=0,options={})=>save(db,catalog,{id:prefix+suffix,kind,requestId:requestId+'-'+suffix,patch,expected},options);
 const local=(id,kind,rev)=>{const row=typeof id==='string'&&id.startsWith(prefix)&&read(db,id,rev);
  requireValue(row&&row.kind===kind&&(rev===undefined||row.rev===rev),'这条记录已经改变，请重新打开。');return row;};
 const now=new Date().toISOString();
 if(role==='ideas'){
  checkEnabled(root,['ideas','sessions']);
  const refIdea=r=>{
   requireValue(r&&Number.isSafeInteger(r.rev)&&r.rev>0,'缺少灵感的版本。');
   return local(r.id,'ideas',r.rev);
  };
  const tidy=data=>{
   if(!data)return;
   requireValue(Array.isArray(data.tags)&&data.tags.length<=5,'标签最多五个。');
   return {title:text(data.title,64).trim(),tags:data.tags.map(t=>text(t,24).trim()),question:text(data.question||'',450,true)};
  };
  if(input.action==='archive'){
   checkEnabled(root,['links']);
   const x=refIdea(input.ref),target=x.id;
   const name='archive-'+hash(target).slice(0,32),old=read(db,prefix+name);
   requireValue(!input.session&&typeof input.active==='boolean'&&input.expected===(old?.rev??0),'归档状态已变化，请刷新后再试。');
   return put(name,'links',{title:'归档 · '+x.title,note:JSON.stringify({target,active:input.active,updated:now}),refs:[ref(x)]},input.expected);
  }
  if(input.action==='star'){
   checkEnabled(root,['links']);
   const session=input.session?ctx.session(input.session):null;
   const x=session?null:refIdea(input.ref);
   const target=session?.id??x.id;
   const name='star-'+hash(target).slice(0,32),old=read(db,prefix+name);
   requireValue(typeof input.active==='boolean'&&input.expected===(old?.rev??0),'收藏已在别处更改，请刷新后再试。');
   return put(name,'links',{title:'收藏 · '+(session?.title||x.title),note:JSON.stringify({target,active:input.active,updated:now}),refs:x?[ref(x)]:[]},input.expected);
  }
  if(input.action==='idea'){
   const source=input.session?ctx.session(input.session):null;
   if(source)requireValue(source.hash===input.sessionHash,'原讨论已更新，请先核对原文。');
   const idea=text(input.text,4000),question=text(input.question??'',160,true).trim(),topic=question||'待整理';
   const sid='topic-'+hash(topic).slice(0,24);
   const topicRow=read(db,prefix+sid)||put(sid,'sessions',{title:topic,note:'本地整理，不修改原讨论。'});
   const refs=[ref(topicRow)];
   const kind=input.origin||'note';
   requireValue(['note','extract','revision','branch','extension','blend'].includes(kind),'请核对这条灵感的来源。');
   let parent=null,origins;
   if(input.parent){
    parent=refIdea({id:input.parent,rev:input.parentRev});refs.push(ref(parent));
    if(kind!=='branch'){
     const newer=list(db).some(x=>x.kind==='ideas'&&x.id.startsWith(prefix)&&x.refs?.[1]?.id===parent.id&&
      !['branch','extension','blend'].includes(JSON.parse(x.note).origin));
     requireValue(!newer,'这条灵感已有修订。请保留输入，刷新后从新版修改或另存为新方向。');
    }
   }
   if(['revision','branch'].includes(kind))requireValue(parent,'原灵感已变化。');
   if(input.origins){
    const src=input.origins;
    requireValue(!parent&&['extension','blend'].includes(kind)&&Array.isArray(src)&&src.length>=1&&src.length<=4&&new Set(src.map(x=>x.id)).size===src.length,'请核对新方向的来源。');
    origins=src.map(r=>ref(refIdea(r)));refs.push(...origins);
   }
   const prior=parent&&JSON.parse(parent.note);
   const info=tidy(input.info);
   let rationale;
   if(kind==='extension'){
    requireValue(origins,'新方向需要关联原灵感。');
    if(input.rationale){
     rationale={kept:text(input.rationale.kept,1200),risk:text(input.rationale.risk,1200),trial:text(input.rationale.trial,1200)};
    }
   }
   if(kind==='extract')requireValue(source,'这条摘录缺少讨论出处。');
   return put('idea-'+rid,'ideas',{title:info?.title||idea.trim().split('\n')[0].slice(0,64),
    note:JSON.stringify({text:idea,question,info,rationale,origin:parent&&kind!=='branch'?'revision':kind,origins,created:now,
     source:source?{id:source.id,title:source.title,hash:source.hash}:prior?.source??null}),refs});
  }
  if(input.action==='topic'){
   checkEnabled(root,['links']);
   const rows=input.refs;
   requireValue(Array.isArray(rows)&&rows.length>0&&rows.length<=4&&new Set(rows.map(r=>r.id)).size===rows.length,'请选择最多四条不同的灵感。');
   const question=text(input.question??'',160,true).trim(),topic=question||'待整理';
   if(input.info)requireValue(rows.length===1,'请逐条确认整理建议。');
   const group='topic-'+hash(topic).slice(0,24);
   const target=read(db,prefix+group)||put(group,'sessions',{title:topic,note:'本地整理，不修改原讨论。'});
   let result;
   for(const r of rows){
    const x=local(r.id,'ideas'),route='group-'+hash(x.id).slice(0,32),old=read(db,prefix+route);
    requireValue(r.rev===x.rev&&(old?.rev??0)===r.expected,'归类已更新，请重新核对。');
    const info=input.info?tidy(input.info):old?JSON.parse(old.note).info:undefined;
    result=put(route,'links',{title:topic,note:JSON.stringify({updated:now,question,info}),refs:[ref(x),ref(target)]},r.expected);
   }
   return result;
  }
  if(input.action==='choice'||input.action==='save-compare'){
   checkEnabled(root,['decisions']);
   const ids=input.refs;
   requireValue(Array.isArray(ids)&&ids.length>0&&ids.length<=4&&new Set(ids.map(x=>x.id)).size===ids.length,'请选取要比较的想法。');
   requireValue(ids.every(r=>Number.isSafeInteger(r.rev)&&r.rev>0),'比较项已改变，请核对。');
   const rows=ids.map(r=>local(r.id,'ideas',r.rev));const chosen=rows.find(x=>x.id===input.chosen);
   const draft=input.action==='save-compare';
   if(!input.previous&&!input.expected){
    const roots=rows.map(start=>{
     const seen=new Set();
     let row=start;
     while(row.refs?.[1]&&(!JSON.parse(row.note).origin||JSON.parse(row.note).origin==='revision')){
      requireValue(!seen.has(row.id),'修订来源无法核对。');
      seen.add(row.id);row=refIdea(row.refs[1]);
     }
     return row.id;
    });
    requireValue(new Set(roots).size===rows.length,'同一条灵感只选一个版本。需要并列比较时，请另开一个方向。');
   }
   const mix=input.chosen==='blend';
   requireValue(chosen||mix||input.chosen==='later'||draft&&!input.chosen,'请保留一项或暂不取舍。');
   // Cross-topic comparisons are notes, not a canonical Brainstorm decision.
   requireValue(ids.length>=2&&ids.length<=4,'请选择 2 至 4 条想法。');
   const angles=Object.fromEntries(rows.map(x=>{
    const fields=input.angles?.[x.id]??['','','',''];
    requireValue(Array.isArray(fields)&&fields.length===4,'比较项已改变，请核对。');
    return [x.id,fields.map(t=>text(t,400,true))];
   }));
   let lenses;
   if(input.lenses){
    requireValue(Array.isArray(input.lenses)&&input.lenses.length===4,'请复核比较维度。');
    lenses=input.lenses.map(x=>text(x,32).trim());
    requireValue(new Set(lenses).size===4,'请给每个维度起不同的名字。');
   }
   const decision={angles,lenses,chosen:input.chosen||'',why:text(input.why??'',2000,draft),next:text(input.next??'',500,true),at:now,project:text(input.project||(draft?'':'未指定'),100,true)};
   if(input.blend||mix)decision.blend=text(input.blend??'',2000,draft||!mix);
   if(input.analysis){
    const a=input.analysis;
    decision.analysis={difference:text(a.difference,1200,true),combination:text(a.combination,1200,true),trial:text(a.trial,1200,true)};
    if(a.edited===true)decision.analysis.edited=true;
    if(a.labels){
     requireValue(Array.isArray(a.labels)&&a.labels.length===rows.length,'分析标题与灵感数量不符。');
     decision.analysis.labels=a.labels.map(x=>text(x,64));
    }
    if(a.anchors){
     requireValue(Array.isArray(a.anchors)&&a.anchors.length===rows.length,'原话与灵感数量不符。');
     decision.analysis.anchors=a.anchors.map((x,j)=>{
      requireValue(JSON.parse(rows[j].note).text.includes(text(x,80)),'引用的条件和原话不符，请重新核对。');
      return x;
     });
    }
   }
   const refs=rows.map(ref),id=input.slot?'compare-'+key(input.slot):null;
   if(input.previous){
    const v=input.previous;
    requireValue(Number.isSafeInteger(v.rev)&&v.rev>0,'旧取舍的版本不完整。');
    const parent=local(v.id,'decisions',v.rev);
    requireValue(parent.id.startsWith(prefix+'choice-')&&JSON.stringify(parent.refs)===JSON.stringify(refs),'请核对关联的旧取舍。');
    decision.previous=ref(parent);
   }
   const prior=id?read(db,prefix+id):null;
   if(draft||id){
    checkEnabled(root,['links']);
    requireValue(id&&(draft||!!prior)&&(!prior||prior.kind==='links'&&!JSON.parse(prior.note).closed&&JSON.stringify(prior.refs)===JSON.stringify(refs)),'草稿已变化，请另存一份。');
    if(prior)requireValue(JSON.stringify(JSON.parse(prior.note).previous)===JSON.stringify(decision.previous),'请核对原草稿的取舍来源。');
    requireValue((prior?.rev??0)===input.expected,'比较草稿已有更新，请先保留当前输入。');
   }
   requireValue(JSON.stringify(decision).length<=28000,'比较内容太长，请先精简较长的分析。');
   if(draft)return put(id,'links',{title:'比较草稿 · '+rows[0].title,refs,note:JSON.stringify(decision)},input.expected);
   if(mix){
    const question=text(input.topic??'',160,true).trim(),topic=question||'待整理',sid='topic-'+hash(topic).slice(0,24);
    const topicRow=read(db,prefix+sid)||put(sid,'sessions',{title:topic,note:'本地整理，不修改原讨论。'});
    const combined=put('mix-'+rid,'ideas',{title:decision.blend.trim().split('\n')[0].slice(0,64),
     note:JSON.stringify({text:decision.blend,question,created:now,source:null,origin:'blend',origins:refs}),refs:[ref(topicRow),...refs]});
    decision.combined=ref(combined);
   }
   const result=put('choice-'+rid,'decisions',{title:mix?'组合 · '+decision.blend.trim().slice(0,45):chosen?'倾向 · '+chosen.title:'暂不取舍',note:JSON.stringify(decision),refs});
   if(prior)put(id,'links',{note:JSON.stringify({closed:ref(result),at:now})},input.expected);
   return result;
  }
 }else{
  checkEnabled(root,['tasks','reviews']);
  if(role==='wind'&&input.action==='reveal'){
   checkEnabled(root,['links']);
   const prior=read(db,prefix+'answers-seen');
   if(prior)return prior;
   return put('answers-seen','links',{title:'本机查阅记录',note:JSON.stringify({at:now})});
  }
  if(role==='blade'&&input.action==='pin'){
   const title=sceneIdentity(input.basis,ctx);
   const name=input.name===undefined?title:'方案 · '+text(input.name,48);
   return put('pin-'+rid,'links',{title:name,note:JSON.stringify(input.basis)});
  }
  if(input.action==='draft'){
   const data=role==='blade'?{part:text(input.part??'',80,true),note:text(input.note,2400),basis:input.basis}:
    {before:text(input.before??'',2000,true),after:text(input.after??'',2000,true),surprise:text(input.surprise??'',2000,true),next:text(input.next??'',2000,true),seen:!!input.seen,build:ctx.build(input.build)};
   if(role==='wind')requireValue([data.before,data.after,data.surprise,data.next].some(x=>x.trim()),'请先记下一句话。');
   if(role==='wind'){
    data.prior=input.prior??'unknown';
    requireValue(['unknown','known','new'].includes(data.prior),'请选择原有了解程度。');
    data.exposedHere=!!read(db,prefix+'answers-seen');
    data.seenAtStart=data.seen;data.priorAtStart=data.prior;
   }
   const title=role==='blade'?sceneIdentity(data.basis,ctx):'试玩 · '+data.build.id;
   const suffix='note-'+key(input.slot),prior=read(db,prefix+suffix);
   if(prior){
    const old=JSON.parse(prior.note);
    requireValue(role==='blade'?JSON.stringify(old.basis)===JSON.stringify(data.basis):old.build.hash===data.build.hash,'这条记录属于另一版本或画面，请新建记录。');
    requireValue(!list(db).some(x=>x.kind==='tasks'&&x.refs?.some(r=>r.id===prior.id)),'这条意见已经提交。请从原记录追加一条。');
    data.created=old.created; if(role==='wind'){
     data.seen=old.seen||data.seen;data.seenAtStart=old.seenAtStart??old.seen;
     data.priorAtStart=old.priorAtStart??old.prior??'unknown';
     data.exposedHere=old.exposedHere||data.exposedHere;
    }
   }
   return put(suffix,'links',{title,note:JSON.stringify({...data,created:data.created||now,updated:now})},input.expected);
  }
  if(input.action==='send'&&role==='blade'){
   const draft=local(input.id,'links');
   requireValue(draft.id.startsWith(prefix+'note-')&&draft.rev===input.expected,'草稿有新版本，请重新核对。');
   const used=list(db).find(x=>x.kind==='tasks'&&x.refs.some(r=>r.id===draft.id));
   requireValue(!used,'这条已进入收件箱，请刷新。');
   const d=JSON.parse(draft.note);
   sceneIdentity(d.basis,ctx);
   const bytes=Buffer.from(JSON.stringify(d,null,2)),title=draft.title;
   const task=put('task-'+rid,'tasks',{title,owner:'动作主责',refs:[ref(draft)]},0,{attachment:{hash:hash(bytes),name:role+'-'+rid+'.json',bytes}});
   const note=(d.part?'【'+d.part+'】':'')+d.note;
   const review=workspaceFeedback(db,catalog,{id:prefix+'review-'+rid,requestId:requestId+'-review',task:task.id,expected:task.rev,choice:'需要修改',note,reviewSource:ctx.test?'agent-self-review':'workbench'});
   return {id:review.id,rev:review.rev,task:task.id};
  }
 }
 throw Error('未登记的操作。');
}
export function records(root,role,input,ctx={}){
 const db=connect(root,false,!input);
 try{
  if(!input){db.exec('BEGIN');const page=journal(db,role);db.exec('COMMIT');return page;}
  const rid=key(input.request);
  if(input.action==='verify'&&role==='blade'){
   checkEnabled(root,['reviews','tasks']);
   requireValue(typeof input.id==='string'&&input.id.startsWith('p2-blade-review-'),'请回到本条意见。');
   const original=read(db,input.id,input.expected),d=feedbackDetails(original)?.handling?.returned;
   requireValue(d&&input.hash===d.artifact&&input.taskExpected===d.task.rev,'请先核对交回版本。');
   const target=attachment(db,read(db,d.task.id,d.task.rev));sceneIdentity(target,ctx);
   return verifyFeedback(db,catalog,{id:input.id,expected:input.expected,requestId:'p2-verify-'+rid,taskExpected:input.taskExpected,choice:input.choice,note:text(input.note),finishTask:false});
  }
  const token='p2-op:'+role+':'+rid,digest=hash(JSON.stringify(input));
  db.exec('BEGIN IMMEDIATE');
  const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(token);
  if(prior){requireValue(prior.digest===digest,'请求内容发生变化，请重新核对。');db.exec('COMMIT');return JSON.parse(prior.result);}
  const v=apply(root,db,role,input,ctx),result={id:v.id,rev:v.rev,...v.task?{task:v.task}:{}};
  db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(token,digest,JSON.stringify(result));
  db.exec('COMMIT');return result;
 }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e;}finally{db.close();}
}
