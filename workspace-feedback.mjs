import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {taskPaused} from './task-state.mjs';
import {save,read,list,Problem,ensureFeedbackGuard,feedbackGuardSql} from './store.mjs';

export function workspaceFeedback(db,catalog,input) {
  if(!['通过','需要修改'].includes(input.choice)||typeof input.note!=='string'||!input.note.trim())throw new Problem(400,'请选择审阅结果并填写意见');
  if(input.reviewSource!==undefined&&!['workbench','agent-self-review'].includes(input.reviewSource))throw new Problem(400,'意见来源未登记');
  const task=read(db,input.task,input.expected);
  if(!task||task.kind!=='tasks')throw new Problem(404,'所评任务修订不可用');
  const refs=[{id:task.id,rev:task.rev}];
  const prior=db.prepare('SELECT result FROM receipts WHERE key=?').get(input.requestId),replayed=Boolean(prior);
  let metadata={type:'task-feedback',createdAt:new Date().toISOString(),reviewSource:input.reviewSource??'workbench'};try{metadata=JSON.parse(JSON.parse(prior.result).note);}catch{}
  const record=save(db,catalog,{id:input.id,kind:'reviews',expected:0,requestId:input.requestId,patch:{
    title:task.title+'的审阅',owner:input.reviewSource==='agent-self-review'?'Agent技术自审':'工作台审阅',
    note:JSON.stringify({...metadata,choice:input.choice,text:input.note,basis:task.rev,artifact:task.artifact?.hash??null}),refs
  }},{basis:{id:task.id,rev:task.rev}});
  return {...record,replayed};
}

export function feedbackDetails(record){
  let note;try{note=JSON.parse(record?.note);}catch{return null;}
  if(record?.kind!=='reviews'||!['通过','需要修改'].includes(note?.choice)||typeof note.text!=='string'||!Number.isSafeInteger(note.basis)||note.basis<1||!record.refs?.[0]||record.refs[0].rev!==note.basis||note.type&&note.type!=='task-feedback')return null;
  return note;
}
export function sameTaskInput(before,current){
  if(!before||!current)return false;
  const basis=record=>Object.fromEntries(Object.entries(record).filter(([key])=>!['id','kind','rev','deliveryAcknowledgements','taskControl','taskNext'].includes(key)));
  return before.id===current.id&&before.kind===current.kind&&isDeepStrictEqual(basis(before),basis(current));
}
export function feedbackInbox(db,{owner}={}){
  return list(db).flatMap(review=>{
    const note=feedbackDetails(review);if(!note||note.choice!=='需要修改')return [];
    const task=read(db,note.handling?.taskId??review.refs[0].id),basis=read(db,review.refs[0].id,review.refs[0].rev);
    if(owner&&note.handling?.actor!==owner&&task?.owner!==owner)return [];
    const returned=note.handling?.returned,paused=taskPaused(task),verifiable=Boolean(!paused&&returned&&review.state==='待确认'&&sameTaskInput(read(db,returned.task.id,returned.task.rev),task)),workflowPhase=note.handling?.verified?.choice==='通过'?'已复验':returned?'待复验':note.handling?'处理中':review.state==='已完成'?'旧流程已关闭':'待接收';
    return [{review,basis,task,verifiable,paused,workflowPhase,phase:paused&&review.state!=='已完成'?'已暂停':workflowPhase,handling:note.handling??null,createdAt:note.createdAt??null}];
  });
}
const stamp=()=>new Date().toISOString();
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function act(db,catalog,action,input,change){
  if(!input||typeof input.requestId!=='string'||!input.requestId.trim()||input.requestId.length>150||typeof input.id!=='string'||!Number.isSafeInteger(input.expected)||input.expected<1)throw new Problem(400,'需要意见、输入修订和请求身份');
  const digest=hash(['feedback-'+action,Object.keys(input).sort().map(key=>[key,input[key]])]),key='feedback-action:'+hash(input.requestId);
  const nested=db.isTransaction;
  if(nested)db.exec('SAVEPOINT feedback_action');else db.exec('BEGIN IMMEDIATE');
  const commit=nested?'RELEASE feedback_action':'COMMIT';
  try{
    const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(key);
    if(prior){if(prior.digest!==digest)throw new Problem(409,'此反馈请求身份已用于其他操作');db.exec(commit);return {...JSON.parse(prior.result),replayed:true};}
    ensureFeedbackGuard(db);
    const review=read(db,input.id),note=feedbackDetails(review);
    if(!note||note.choice!=='需要修改'||review.rev!==input.expected)throw new Problem(409,'意见或处理修订已变化，请重新核对');
    const result=change({review,note,saveReview:(state,body,extraRefs=[])=>save(db,catalog,{id:review.id,kind:'reviews',expected:review.rev,requestId:key+':review',patch:{state,owner:body.handling.actor,note:JSON.stringify(body),refs:[review.refs[0],...extraRefs]}},{feedbackHandling:true}),saveTask:(task,patch)=>save(db,catalog,{id:task.id,kind:'tasks',expected:task.rev,requestId:key+':task',patch})});
    db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(key,digest,JSON.stringify(result));db.exec(commit);return result;
  }catch(error){
    if(db.isTransaction)db.exec(nested?'ROLLBACK TO feedback_action; RELEASE feedback_action':'ROLLBACK');
    throw error;
  }
}
export function receiveFeedback(db,catalog,input){
  return act(db,catalog,'receive',input,({review,note,saveReview,saveTask})=>{
    if(note.handling||!['待处理','进行中'].includes(review.state)||typeof input.actor!=='string'||!input.actor.trim()||input.actor.length>180||!Number.isSafeInteger(input.taskExpected))throw new Problem(409,'请明确接收人和当前任务版本；已有接收回执沿原处理继续');
    const task=read(db,input.taskId??review.refs[0].id);
    if(taskPaused(task))throw new Problem(409,'处理任务已暂停，请先明确恢复再接收意见');
    if(!task||task.kind!=='tasks'||task.rev!==input.taskExpected||task.state==='已完成'||task.id!==review.refs[0].id&&!task.refs.some(ref=>ref.id===review.id||ref.id===review.refs[0].id&&ref.rev===review.refs[0].rev))throw new Problem(409,'当前处理任务已变化、已完成或没有关联原意见');
    const handling={schema:1,actor:input.actor,taskId:task.id,receivedAt:stamp(),receivedRequest:input.requestId,inputRev:task.rev,sourceReviewRev:review.rev,claimedReviewRev:review.rev+1,round:1,returned:null,verified:null};
    const received=saveReview('进行中',{...note,handling});
    const refs=[...task.refs.filter(ref=>ref.id!==review.id),{id:received.id,rev:received.rev}];
    const claimed=saveTask(task,{state:'进行中',owner:input.actor,refs});
    return {review:received,task:claimed,phase:'已接收'};
  });
}
export function returnFeedback(db,catalog,input){
  return act(db,catalog,'return',input,({review,note,saveReview})=>{
    const handling=note.handling,task=handling&&read(db,handling.taskId);
    if(taskPaused(task))throw new Problem(409,'处理任务已暂停，请先明确恢复再登记交回');
    if(!['进行中','待确认'].includes(review.state)||!handling||handling.returned?.task.rev===input.taskRev||handling.actor!==input.actor||typeof input.summary!=='string'||!input.summary.trim()||input.summary.length>10000||!task?.artifact||task.rev!==input.taskRev||task.state!=='待确认'||!task.refs.some(ref=>ref.id===review.id&&ref.rev===handling.claimedReviewRev)||task.rev<=handling.inputRev)throw new Problem(409,'请先由原接收人交回当前任务的新文件，并提供处理说明');
    const returned={at:stamp(),requestId:input.requestId,summary:input.summary,task:{id:task.id,rev:task.rev},artifact:task.artifact.hash};
    const result=saveReview('待确认',{...note,handling:{...handling,returned,verified:null}},[{id:task.id,rev:task.rev}]);
    return {review:result,task,phase:'待复验'};
  });
}
export function verifyFeedback(db,catalog,input){
  return act(db,catalog,'verify',input,({review,note,saveReview,saveTask})=>{
    const handling=note.handling,returned=handling?.returned,task=returned&&read(db,returned.task.id);
    if(taskPaused(task))throw new Problem(409,'处理任务已暂停，请先明确恢复再复验');
    if(review.state!=='待确认'||!returned||!['通过','需要修改'].includes(input.choice)||typeof input.note!=='string'||!input.note.trim()||input.note.length>10000||typeof input.finishTask!=='boolean'||!task||![task.rev,returned.task.rev].includes(input.taskExpected)||!sameTaskInput(read(db,returned.task.id,returned.task.rev),task)||task.artifact?.hash!==returned.artifact||task.state!=='待确认')throw new Problem(409,'请核对这次交回的准确版本并填写复验意见');
    const verified={at:stamp(),requestId:input.requestId,choice:input.choice,note:input.note,task:{...returned.task},artifact:returned.artifact,finishTask:input.finishTask};
    const next=input.choice==='通过'?{...handling,verified}:{...handling,verified,returned:null,round:handling.round+1,inputRev:task.rev,claimedReviewRev:review.rev+1};
    const resolved=saveReview(input.choice==='通过'?'已完成':'进行中',{...note,handling:next},[{...returned.task}]);
    let changed=task;
    if(input.choice==='需要修改')changed=saveTask(task,{state:'进行中',refs:[...task.refs.filter(ref=>ref.id!==review.id),{id:resolved.id,rev:resolved.rev}]});
    else if(input.finishTask){
      const open=feedbackInbox(db).filter(row=>row.review.id!==review.id&&row.task?.id===task.id&&row.review.state!=='已完成');
      if(open.length)throw new Problem(409,'该任务还有其他未闭合意见，可先复验此意见并保留任务状态');
      changed=saveTask(task,{state:'已完成'});
    }
    return {review:resolved,task:changed,phase:input.choice==='通过'?'复验通过':'需继续处理'};
  });
}

export function inspectFeedback(db){
  const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
  let guarded=false;
  for(const history of db.prepare('SELECT id,rev,data FROM history').iterate()){
    const record=JSON.parse(history.data);if(record.kind!=='reviews')continue;
    let body;try{body=JSON.parse(record.note);}catch{continue;}
    const h=body?.handling;if(!h)continue;
    if(!guarded){if(db.prepare('SELECT enabled FROM feedback_write_guard WHERE slot=1').get()?.enabled!==0)throw new Problem(409,'反馈写入保护未处于关闭状态');for(const sql of feedbackGuardSql){const name=/CREATE TRIGGER (\w+)/.exec(sql)[1],actual=db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").get(name)?.sql;if(actual!==sql)throw new Problem(409,'反馈回执的旧写入者保护缺失或改变：'+name);}guarded=true;}
    const note=feedbackDetails(record),original=h.sourceReviewRev&&feedbackDetails(read(db,record.id,h.sourceReviewRev));
    const input=read(db,h.taskId,h.inputRev),claimed=read(db,record.id,h.claimedReviewRev);
    const good=note&&h.schema===1&&typeof h.actor==='string'&&h.actor.trim()&&h.actor.length<=180&&record.owner===h.actor&&validTime(h.receivedAt)&&Number.isSafeInteger(h.round)&&h.round>=1&&input?.kind==='tasks'&&claimed?.kind==='reviews'&&original&&['choice','text','basis','artifact','createdAt','reviewSource'].every(key=>JSON.stringify(note[key])===JSON.stringify(original[key]));
    if(!good)throw new Problem(409,'意见接收回执或原依据无效：'+record.id+' / '+record.rev);
    const delivery=h.returned;
    if(delivery){const task=read(db,delivery.task?.id,delivery.task?.rev);
      if(!['待确认','已完成'].includes(record.state)||!validTime(delivery.at)||typeof delivery.summary!=='string'||!delivery.summary.trim()||delivery.task?.id!==h.taskId||task?.kind!=='tasks'||task.artifact?.hash!==delivery.artifact||!task.refs.some(ref=>ref.id===record.id&&ref.rev===h.claimedReviewRev)||!record.refs.some(ref=>ref.id===task.id&&ref.rev===task.rev))throw new Problem(409,'意见交回文件与固定版本不符：'+record.id+' / '+record.rev);
    }else if(record.state!=='进行中')throw new Problem(409,'意见处理状态与交回回执不符：'+record.id+' / '+record.rev);
    const verified=h.verified;
    if(verified){const task=read(db,verified.task?.id,verified.task?.rev);
      if(!validTime(verified.at)||!['通过','需要修改'].includes(verified.choice)||typeof verified.note!=='string'||!verified.note.trim()||verified.task?.id!==h.taskId||task?.artifact?.hash!==verified.artifact||verified.choice==='通过'&&(!delivery||record.state!=='已完成'||delivery.task.rev!==verified.task.rev)||verified.choice==='需要修改'&&(delivery||record.state!=='进行中'))throw new Problem(409,'意见复验回执与交回依据不符：'+record.id+' / '+record.rev);
    }else if(record.state==='已完成')throw new Problem(409,'意见缺少明确复验结果：'+record.id+' / '+record.rev);
  }
}
