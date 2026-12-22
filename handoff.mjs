import {registerDelivery} from './delivery-status.mjs';
import {createHash} from 'node:crypto';
import {realpathSync,statSync,readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {loadConfig,catalog} from './instance.mjs';
import {connect,list,read,save,Problem} from './store.mjs';

const choices=['试做','搁置'];
function stableId(prefix,parts){
  return prefix+':'+createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
function decisionId(source,id){
  return stableId('adoption',[source,id]);
}
function taskId(decision){
  return stableId('trial',[decision.id,decision.rev]);
}
export function bindPeers(root,paths=[]){
  const localId=loadConfig(root).projectId, peers=new Map();
  for(const path of paths){
    const canonical=realpathSync(path), {projectId,title}=loadConfig(canonical);
    if(projectId===localId||peers.has(projectId))throw new Problem(400,'关联来源身份重复');
    peers.set(projectId,{path:canonical,title,projectId});
  }
  return peers;
}
function fromPeer(peers,id,fn){
  const peer=peers.get(id);
  if(!peer)throw new Problem(404,'来源未接入');
  if(loadConfig(peer.path).projectId!==id)throw new Problem(409,'来源身份变化，请重新指定');
  const db=connect(peer.path,false,true);
  try{return fn(db,peer);}finally{db.close();}
}
function requireModule(root,id){
  if(!loadConfig(root).modules.includes(id))throw new Problem(409,'当前预设未启用「'+catalog.modules[id]+'」');
}
function historyAvailable(db,origin){
  const item=read(db,origin.id,origin.rev);
  return item?.kind==='ideas'?item:undefined;
}
function resolved(db,decision){
  const task=read(db,taskId(decision));
  if(task&&!task.refs.some(r=>r.id===decision.id&&r.rev===decision.rev))throw new Problem(409,'任务引用与原决定不符');
  return {decision,task:task??null};
}
export function board(root,db,peers){
  requireModule(root,'links');
  const me=loadConfig(root).projectId, local=list(db);
  const candidates=[],outcomes=[],unavailable=[];
  for(const peer of peers.values()){
    try{
      fromPeer(peers,peer.projectId,source=>{
        const records=list(source),byCandidate=new Map();
        for(const row of records){
          if(row.kind!=='decisions'||row.shareConclusion!==true||!row.nextAction)continue;
          for(const ref of row.refs.slice(1)){
            const notes=byCandidate.get(ref.id)??[];
            notes.push({title:row.title,note:row.note,nextAction:row.nextAction,rev:row.rev,id:row.id,basisRev:ref.rev});
            byCandidate.set(ref.id,notes);
          }
        }
        for(const item of records){
          if(item.kind==='ideas'){
            const decision=read(db,decisionId(peer.projectId,item.id));
            candidates.push({peer:peer.title,source:peer.projectId,item,conclusions:byCandidate.get(item.id)??[],
              ...(decision?{...resolved(db,decision),basis:historyAvailable(source,decision.origin)??null}:{decision:null})});
          }else if(item.origin?.projectId===me){
            outcomes.push({peer:peer.title,source:peer.projectId,...resolved(source,item),basis:historyAvailable(db,item.origin)??null});
          }
        }
      });
    }catch(error){unavailable.push({peer:peer.title,message:error.status?error.message:'暂时无法读取来源'});}
  }
  const decisions=local.filter(item=>item.origin).map(item=>resolved(db,item));
  return {projectId:me,candidates,outcomes,decisions,unavailable};
}
export function decide(root,db,peers,input){
  requireModule(root,'links');
  if(!input||!choices.includes(input.choice))throw new Problem(400,'选择试做或搁置');
  const {source,id,rev,choice,expected,requestId}=input;
  if(typeof requestId!=='string'||!requestId)throw new Problem(400,'缺少决定请求标识');
  if(!Number.isSafeInteger(rev)||rev<1||typeof id!=='string')throw new Problem(400,'请选择确切的候选修订');
  const origin={projectId:source,id,rev};
  const seen=input.seenRevision??rev;
  if(!Number.isSafeInteger(seen)||seen<rev)throw new Problem(400,'请核对候选版本');
  const basis=fromPeer(peers,source,other=>{
    const latest=read(other,id);
    if(latest?.kind==='ideas'&&latest.rev!==seen&&!db.prepare('SELECT 1 FROM receipts WHERE key=?').get(requestId)){
      throw new Problem(409,'候选已有新版，请核对后再提交');
    }
    return historyAvailable(other,origin);
  });
  if(!basis)throw new Problem(404,'找不到候选原版本');
  return save(db,catalog,{requestId,id:decisionId(source,id),kind:'links',expected,
    patch:{title:basis.title,note:input.note??'',origin,choice}},{decision:true});
}
export function ensureTask(root,db,input){
  requireModule(root,'links');requireModule(root,'tasks');
  const decision=read(db,input?.id);
  if(!decision?.origin||decision.rev!==input.rev||decision.choice!=='试做')throw new Problem(409,'试做决定已变化，请核对');
  const existing=resolved(db,decision).task;
  if(existing)return existing;
  const id=taskId(decision);
  const receipt=save(db,catalog,{id,requestId:id,kind:'tasks',expected:0,
    patch:{title:'试玩验证 · '+decision.title,note:decision.note,refs:[{id:decision.id,rev:decision.rev}]}},{trialDecision:decision});
  return read(db,receipt.id);
}

export function deliver(db,id,expected,file){
  if(!Number.isSafeInteger(expected)||!file)throw new Problem(400,'需要任务、输入修订和文件');
  const info=statSync(file);
  if(!info.isFile()||info.size>8*1024*1024)throw new Problem(400,'当前支持 8 MiB 以内的单文件交回');
  const bytes=readFileSync(file);
  db.exec('BEGIN IMMEDIATE');
  try {
    const result=stageDelivery(db,id,expected,basename(file),bytes);
    db.exec('COMMIT');return result;
  }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}
}

// The caller owns the transaction, so a reply and its exact bytes can commit together.
export function stageDelivery(db,id,expected,name,bytes){
  if(!db.isTransaction||!Number.isSafeInteger(expected)||!Buffer.isBuffer(bytes)||bytes.length>8*1024*1024||
     typeof name!=='string'||!name||basename(name)!==name)throw new Problem(400,'交回文件或输入修订无效');
  const base=read(db,id,expected);
  if(!base||base.kind!=='tasks'||base.state!=='进行中')throw new Problem(409,'交回需要进行中任务的输入版本');
  const hash=createHash('sha256').update(bytes).digest('hex');
  const result=save(db,catalog,{id,kind:'tasks',expected,requestId:stableId('deliver',[id,expected,hash,name]),
    patch:{state:'待确认'}},{attachment:{hash,name,bytes}});
  registerDelivery(db,catalog,result);
  return result;
}

export function deliveredFile(db,peers,{source,id,rev},ownId){
  function get(conn){
    const row=read(conn,id,rev);
    if(!row?.artifact)throw new Problem(404,'此版本没有交回文件');
    if(source){
      const ref=row.refs?.[0], decision=ref&&read(conn,ref.id,ref.rev);
      if(decision?.origin?.projectId!==ownId)throw new Problem(404,'此交付未关联当前工作流');
    }
    const blob=conn.prepare('SELECT bytes FROM attachments WHERE hash=?').get(row.artifact.hash);
    if(!blob||createHash('sha256').update(blob.bytes).digest('hex')!==row.artifact.hash)throw new Problem(409,'交回文件校验失败');
    return {name:row.artifact.name,bytes:blob.bytes};
  }
  return source?fromPeer(peers,source,get):get(db);
}
