import {readFileSync,statSync,realpathSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {Problem} from './store.mjs';
import {nativePath,nativeAtlasState} from './native-source.mjs';
import {atlasReviewGrant,atlasReviewAccess} from './native-atlas-contract.mjs';

const hash=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function text(value,max,label){if(typeof value!=='string'||value.length>max)throw new Problem(400,label+'格式或长度无效');return value.trim();}
function checked(input){
  if(!input||Array.isArray(input)||Object.keys(input).some(key=>!['module','taskId','sourceRev','accessRevision','assetId','versionId','versionKey','decision','scope','note','actor','requestId'].includes(key)))throw new Problem(400,'只允许原候选的单项审阅');
  const value={module:text(input.module,200,'来源'),taskId:text(input.taskId,1800,'任务'),sourceRev:input.sourceRev,accessRevision:input.accessRevision,assetId:text(input.assetId,200,'资源'),versionId:text(input.versionId,200,'版本'),versionKey:input.versionKey,decision:input.decision,scope:text(input.scope,1000,'审阅范围'),note:text(input.note,12000,'意见'),actor:text(input.actor,100,'审阅人'),requestId:text(input.requestId,150,'请求编号')};
  if(!value.module||!value.assetId||!value.versionId||!value.scope||!value.actor||!value.requestId||![value.sourceRev,value.accessRevision,value.versionKey].every(sha)||!['adopted','revise','rejected'].includes(value.decision))throw new Problem(400,'请明确所评版本、审阅人、范围和结论');
  return value;
}
function catalogState(source,grant){
  const projected=nativeAtlasState(source,grant.documentId);
  const file=nativePath(source.path,source.documents.find(item=>item.id===grant.documentId).path);
  if(statSync(file).size>8*1024*1024)throw new Problem(413,'原目录超过读取范围');
  const bytes=readFileSync(file),catalog=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
  if(hash(bytes)!==projected.inputs[0].hash)throw new Problem(409,'原目录正在更新，请重读候选');
  const ids=catalog.atlas.reviews.map(review=>review.id).filter(id=>id!==undefined);
  if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw new Problem(409,'原意见身份存在重复或缺陷，先保全并核对原记录');
  return {...projected,catalog,hash:hash(bytes)};
}
function liveService(source,grant){
  let lock;
  try{const file=nativePath(source.path,grant.lockFile);if(statSync(file).size>16384)throw Error();lock=JSON.parse(readFileSync(file,'utf8'));}catch{throw new Problem(503,'原资源工作台未提供可核对的运行入口；意见输入可保留后重试');}
  try{
    const url=new URL(lock.url);
    if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash||url.origin!==lock.url||!Number.isSafeInteger(lock.pid)||lock.pid<=0||realpathSync(lock.root)!==source.path)throw Error();
    process.kill(lock.pid,0);
    return {url:url.origin,pid:lock.pid};
  }catch{throw new Problem(503,'原资源服务已停止或身份不符；未启动、清理或替换原服务');}
}
async function request(url,options,timeout){
  const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(timeout)});
  if(!response.headers.get('content-type')?.startsWith('application/json'))throw Error('protocol');
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;if(size>16*1024*1024){await response.body.cancel().catch(()=>{});throw Error('limit');}chunks.push(chunk);}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!response.ok)throw new Problem(response.status===409?409:502,response.status===409?'原目录已有变化，需重新核对；当前输入仍保留':'原资源接口未确认保存');
  return body;
}
function ledger(root){
  const dir=join(root,'workbench/.private');mkdirSync(dir,{recursive:true});
  try{writeFileSync(join(dir,'.gitignore'),'*\n',{flag:'wx'});}catch(error){if(error.code!=='EEXIST')throw error;}
  const db=new DatabaseSync(join(dir,'native-review.sqlite'));
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS requests(source TEXT NOT NULL,key TEXT NOT NULL,digest TEXT NOT NULL,access TEXT NOT NULL,basis TEXT NOT NULL,before_ids TEXT NOT NULL,result TEXT,PRIMARY KEY(source,key))');
  return db;
}
function matched(state,row,value){
  const before=new Set(JSON.parse(row.before_ids));
  return state.catalog.atlas.reviews.filter(review=>typeof review.id==='string'&&!before.has(review.id)&&review.asset_id===value.assetId&&review.version_id===value.versionId&&review.version_key===value.versionKey&&review.decision===value.decision&&review.scope===value.scope&&review.note===value.note&&review.actor===value.actor);
}
export function inspectNativeAtlasReviews(root){
  const file=join(root,'workbench/.private/native-review.sqlite');if(!existsSync(file))return {requests:0,saved:0,pending:0};
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    if(db.prepare('PRAGMA quick_check').all().some(row=>row.quick_check!=='ok'))throw Error('原审阅请求恢复库损坏，请保全后核对');
    const rows=db.prepare('SELECT * FROM requests').all();let saved=0;
    for(const row of rows){
      if(typeof row.source!=='string'||!row.source||row.source.length>200||typeof row.key!=='string'||!row.key||row.key.length>150||![row.digest,row.access,row.basis].every(sha))throw Error('原审阅请求身份或依据摘要无效');
      const ids=JSON.parse(row.before_ids);if(!Array.isArray(ids)||ids.length>100000||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!id))throw Error('原审阅请求恢复依据无效');
      if(row.result!==null){const result=JSON.parse(row.result);if(result.status!=='saved'||result.module!==row.source||typeof result.taskId!=='string'||typeof result.assetId!=='string'||typeof result.versionId!=='string'||![result.versionKey,result.catalogRevision].every(sha)||!['adopted','revise','rejected'].includes(result.decision)||!Array.isArray(result.originalReviewIds)||!result.originalReviewIds.length||new Set(result.originalReviewIds).size!==result.originalReviewIds.length||result.originalReviewIds.some(id=>typeof id!=='string'||!id)||Object.keys(result).some(key=>!['status','module','taskId','assetId','versionId','versionKey','decision','catalogRevision','originalReviewIds','evidence','replayed'].includes(key)))throw Error('原审阅保存回执的来源或原意见指针无效');saved++;}
    }
    return {requests:rows.length,saved,pending:rows.length-saved};
  }finally{db.close();}
}
// Only request identities, original review pointers and recovery evidence live here.
// The original catalog is the sole opinion/state store. No automatic source startup.
export function nativeAtlasReviewer(root,resolveSource,{timeout=12000}={}){
  const flights=new Map();
  async function perform(value){
    function authorized(){const source=resolveSource(value.module),grant=atlasReviewGrant(source);if(!grant||atlasReviewAccess(source)!==value.accessRevision)throw new Problem(403,'原审阅保存范围或绑定已变化，请保留输入并重新核对');return {source,grant};}
    let {source,grant}=authorized(),state=catalogState(source,grant);
    const db=ledger(root),digest=hash(value);
    try{
      let row=db.prepare('SELECT * FROM requests WHERE source=? AND key=?').get(value.module,value.requestId);
      if(row&&(row.digest!==digest||row.access!==value.accessRevision))throw new Problem(409,'该请求编号已用于其他输入，请保留原请求再核对');
      function confirmed(replayed){
        const reviews=matched(state,row,value);
        if(!reviews.length)return null;
        const result={status:'saved',module:value.module,taskId:value.taskId,assetId:value.assetId,versionId:value.versionId,versionKey:value.versionKey,decision:value.decision,catalogRevision:state.hash,originalReviewIds:reviews.map(review=>review.id),evidence:'在原目录确认本请求开始后出现的同版本、同内容意见；不据此推断主责已接收或处理',replayed};
        db.prepare('UPDATE requests SET result=? WHERE source=? AND key=?').run(JSON.stringify(result),value.module,value.requestId);return result;
      }
      if(row){const result=confirmed(true);if(result)return result;if(row.result)throw new Problem(409,'原意见记录已变化，不能沿旧回执宣称保存成功');if(state.hash!==row.basis)throw new Problem(409,'原目录已有其他改动，未发现本次意见；保留输入并重新核对');}
      else {
        const task=state.tasks.find(task=>task.id===value.taskId);
        if(!task||task.rev!==value.sourceRev||task.originalId!==value.assetId||task.atlasCandidate.id!==value.versionId||task.atlasCandidate.key!==value.versionKey||task.sourceStatus!=='producer-review')throw new Problem(409,'所评候选或阶段已变化，请保留意见并重新核对当前版本');
        db.prepare('INSERT OR IGNORE INTO requests(source,key,digest,access,basis,before_ids) VALUES(?,?,?,?,?,?)').run(value.module,value.requestId,digest,value.accessRevision,state.hash,JSON.stringify(state.catalog.atlas.reviews.map(review=>review.id).filter(id=>typeof id==='string')));
        row=db.prepare('SELECT * FROM requests WHERE source=? AND key=?').get(value.module,value.requestId);
        if(row.digest!==digest||row.access!==value.accessRevision)throw new Problem(409,'该请求编号已用于其他输入');
      }
      const service=liveService(source,grant);
      let original;
      try{original=await request(service.url+'/api/state',{},timeout);}catch(error){if(error instanceof Problem)throw error;throw new Problem(503,'无法核对原资源接口；当前输入保留，可在原服务可用后重试');}
      ({source,grant}=authorized());state=catalogState(source,grant);
      const already=confirmed(true);if(already)return already;
      if(state.hash!==row.basis||state.revision!==value.sourceRev)throw new Problem(409,'等候期间原候选已变化，未提交意见');
      const same=liveService(source,grant);
      if(same.pid!==service.pid||same.url!==service.url)throw new Problem(409,'原资源服务已更换，未提交意见');
      const asset=original.assets?.find(asset=>asset.id===value.assetId),version=asset?.versions?.find(version=>version.id===asset.current_version);
      if(original.project?.id!==grant.projectId||original.revision!==row.basis||!sha(original.token)||!version||version.id!==value.versionId||version.key!==value.versionKey||!version.verified||asset.demand_stage!=='producer-review')throw new Problem(409,'原接口身份、媒体或当前候选不匹配，未提交意见');
      const action={operation:'review',asset_id:value.assetId,version_id:value.versionId,version_key:value.versionKey,decision:value.decision,scope:value.scope,note:value.note,actor:value.actor};
      let problem;
      try{await request(service.url+'/api/change',{method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Token':original.token},body:JSON.stringify({revision:row.basis,action})},timeout);}catch(error){problem=error;}
      // A lost response does not prove a failed write. Reconcile the original record.
      ({source,grant}=authorized());state=catalogState(source,grant);
      const result=confirmed(false);if(result)return result;
      if(problem instanceof Problem&&problem.status===409)throw problem;
      return {status:'pending',module:value.module,requestId:value.requestId,reason:'原接口尚未留下可确认的意见；保留本次输入和请求编号，再次核对，不代表处理完成'};
    }finally{db.close();}
  }
  return input=>{
    const value=checked(input),key=JSON.stringify([value.module,value.requestId]),digest=hash(value),prior=flights.get(key);
    if(prior){if(prior.digest!==digest)return Promise.reject(new Problem(409,'正在保存的请求不能更换输入'));return prior.promise;}
    const promise=perform(value).finally(()=>flights.delete(key));flights.set(key,{digest,promise});return promise;
  };
}
