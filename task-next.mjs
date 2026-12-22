import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {read,save,Problem,ensureTaskNextGuard,taskNextGuardSql} from './store.mjs';
import {sameTaskInput} from './workspace-feedback.mjs';
import {nextTargets} from './task-state.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex'),key=id=>'task-next:'+hash(id);
export {nextTargets};
export function validTaskNext(value){
 const keys=['schema','target','actor','action','reason','recordedBy','at','basisRev','requestId'];
 return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))&&value.schema===1&&nextTargets.includes(value.target)&&typeof value.actor==='string'&&value.actor.length<=180&&typeof value.action==='string'&&value.action.length<=2000&&typeof value.reason==='string'&&value.reason.length<=2000&&(value.target==='unknown'?!value.actor&&!value.action:!!value.actor.trim()&&!!value.action.trim())&&typeof value.recordedBy==='string'&&value.recordedBy.trim()&&value.recordedBy.length<=180&&typeof value.at==='string'&&Number.isFinite(Date.parse(value.at))&&Number.isSafeInteger(value.basisRev)&&value.basisRev>=1&&typeof value.requestId==='string'&&value.requestId.trim()&&value.requestId.length<=150;
}
export function setTaskNext(db,catalog,input){
 const fields=['id','expected','target','actor','action','reason','recordedBy','requestId'];
 if(!input||typeof input!=='object'||Object.keys(input).some(k=>!fields.includes(k))||typeof input.id!=='string'||!input.id||!Number.isSafeInteger(input.expected)||input.expected<1||!nextTargets.includes(input.target)||typeof input.recordedBy!=='string'||!input.recordedBy.trim()||input.recordedBy.length>180||typeof input.requestId!=='string'||!input.requestId.trim()||input.requestId.length>150||['actor','action','reason'].some(k=>input[k]!==undefined&&typeof input[k]!=='string'))throw new Problem(400,'需要任务、当前修订、下一行动对象、记录署名和请求身份');
 const body={id:input.id,expected:input.expected,target:input.target,actor:(input.actor??'').trim(),action:(input.action??'').trim(),reason:(input.reason??'').trim(),recordedBy:input.recordedBy.trim(),requestId:input.requestId},value={schema:1,...Object.fromEntries(Object.entries(body).filter(([k])=>!['id','expected'].includes(k))),at:new Date().toISOString(),basisRev:body.expected};
 if(!validTaskNext(value))throw new Problem(400,'请明确执行者和下一动作；未知时留空执行者及动作，说明不超过2000字');
 const identity=key(input.requestId),digest=hash(body);db.exec('BEGIN IMMEDIATE');
 try{
  const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(identity);if(prior){if(prior.digest!==digest)throw new Problem(409,'此下一行动请求已用于其他内容');db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true};}
  const task=read(db,body.id);if(task?.kind!=='tasks'||task.rev!==body.expected)throw new Problem(409,'任务已变化，请保留输入并核对当前修订');if(task.state==='已完成')throw new Problem(409,'已完成任务不登记新的下一行动');
  ensureTaskNextGuard(db);const changed=save(db,catalog,{id:task.id,kind:'tasks',expected:task.rev,requestId:identity+':record',patch:{taskNext:value}},{taskAction:true}),result={task:changed,nextAction:taskNextStatus(db,changed),requestId:input.requestId};
  db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(identity,digest,JSON.stringify(result));db.exec('COMMIT');return result;
 }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}
}
export function taskNextStatus(db,task){
 const value=task.taskNext;if(value===undefined)return undefined;
 if(!validTaskNext(value))return {status:'invalid',target:'unknown',actor:'',action:'',reason:'下一行动原记录格式待核对'};
 const basis=read(db,task.id,value.basisRev),current=sameTaskInput(basis,task),status=!current?'outdated':value.target==='unknown'?'unknown':'current';
 return {status,target:status==='current'?value.target:'unknown',actor:value.actor,action:value.action,reason:value.reason,recordedAt:value.at,recordedBy:value.recordedBy,basisRev:value.basisRev};
}
export function inspectTaskNext(db){
 const seen=new Map();let guarded=false;
 for(const row of db.prepare('SELECT data FROM history').iterate()){
  const record=JSON.parse(row.data),value=record.taskNext;if(value===undefined)continue;
  if(record.kind!=='tasks'||!validTaskNext(value))throw new Problem(409,'下一行动回执格式无效：'+record.id);
  if(!guarded){if(db.prepare('SELECT enabled FROM task_next_write_guard WHERE slot=1').get()?.enabled!==0)throw new Problem(409,'下一行动写入保护未关闭');for(const sql of taskNextGuardSql){const name=/CREATE TRIGGER (\w+)/.exec(sql)[1];if(db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").get(name)?.sql!==sql)throw new Problem(409,'下一行动写入保护缺失或改变：'+name);}guarded=true;}
  const identity=JSON.stringify([record.id,value.requestId]);if(seen.has(identity)){if(!isDeepStrictEqual(seen.get(identity),value))throw new Problem(409,'同一下一行动回执被后续修订改变：'+record.id);continue;}seen.set(identity,value);
  const basis=read(db,record.id,value.basisRev),event=read(db,record.id,value.basisRev+1),receipt=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(key(value.requestId)),body={id:record.id,expected:value.basisRev,target:value.target,actor:value.actor,action:value.action,reason:value.reason,recordedBy:value.recordedBy,requestId:value.requestId};let result;try{result=JSON.parse(receipt.result);}catch{}
  if(basis?.kind!=='tasks'||basis.state==='已完成'||!event||!isDeepStrictEqual(event.taskNext,value)||!sameTaskInput(basis,event)||receipt?.digest!==hash(body)||!isDeepStrictEqual(result?.task,event))throw new Problem(409,'下一行动与原任务或请求依据不符：'+record.id);
 }
}
