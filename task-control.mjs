import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {read,save,Problem,ensureTaskControlGuard,taskControlGuardSql} from './store.mjs';
import {taskPaused,legacyTaskPause} from './task-state.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const identity=id=>'task-control:'+hash(id);
const content=row=>Object.fromEntries(Object.entries(row).filter(([key])=>!['id','kind','rev','taskControl'].includes(key)));
export function validTaskControl(value){
 const keys=['schema','paused','action','reason','actor','at','basisRev','requestId'];
 return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key))&&value.schema===1&&['pause','resume'].includes(value.action)&&value.paused===(value.action==='pause')&&typeof value.reason==='string'&&value.reason.length<=2000&&(!value.paused||value.reason.trim())&&typeof value.actor==='string'&&value.actor.trim()&&value.actor.length<=180&&typeof value.at==='string'&&Number.isFinite(Date.parse(value.at))&&Number.isSafeInteger(value.basisRev)&&value.basisRev>=1&&typeof value.requestId==='string'&&value.requestId.trim()&&value.requestId.length<=150;
}
export function controlTask(db,catalog,input){
 if(!input||typeof input!=='object'||Object.keys(input).some(key=>!['id','expected','action','reason','actor','requestId'].includes(key))||typeof input.id!=='string'||!input.id||!Number.isSafeInteger(input.expected)||input.expected<1||!['pause','resume'].includes(input.action)||typeof input.actor!=='string'||!input.actor.trim()||input.actor.length>180||typeof input.requestId!=='string'||!input.requestId.trim()||input.requestId.length>150||input.reason!==undefined&&typeof input.reason!=='string')throw new Problem(400,'需要任务、当前修订、操作署名及请求身份');
 const body={id:input.id,expected:input.expected,action:input.action,actor:input.actor.trim(),reason:(input.reason??'').trim(),requestId:input.requestId};if(body.reason.length>2000||body.action==='pause'&&!body.reason)throw new Problem(400,'暂停需要说明原因或恢复条件，最多2000字');
 const key=identity(input.requestId),digest=hash(body);db.exec('BEGIN IMMEDIATE');
 try{
  const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(key);if(prior){if(prior.digest!==digest)throw new Problem(409,'此暂停/恢复请求已用于其他内容');db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true};}
  const task=read(db,input.id);if(task?.kind!=='tasks'||task.rev!==input.expected)throw new Problem(409,'任务已变化，请保留输入并核对当前修订');if(task.state==='已完成')throw new Problem(409,'已完成任务不进入暂停/恢复流程');if(legacyTaskPause(task))throw new Problem(409,'原任务以阶段文字标记暂停，请原主责核对阶段后再使用暂停控制');
  if((input.action==='pause')===taskPaused(task))throw new Problem(409,input.action==='pause'?'任务已暂停，请沿原记录恢复':'任务当前没有暂停');
  ensureTaskControlGuard(db);const taskControl={schema:1,paused:input.action==='pause',action:input.action,reason:body.reason,actor:body.actor,at:new Date().toISOString(),basisRev:task.rev,requestId:input.requestId};
  const changed=save(db,catalog,{id:task.id,kind:'tasks',expected:task.rev,requestId:key+':record',patch:{taskControl}},{taskControl:true}),result={task:changed,action:input.action,paused:taskControl.paused,requestId:input.requestId};
  db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(key,digest,JSON.stringify(result));db.exec('COMMIT');return result;
 }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}
}
export function inspectTaskControls(db){
 const seen=new Map();let guarded=false;
 for(const row of db.prepare("SELECT data FROM history").iterate()){
  const record=JSON.parse(row.data),value=record.taskControl;if(value===undefined)continue;
  if(record.kind!=='tasks'||!validTaskControl(value))throw new Problem(409,'任务暂停回执格式无效：'+record.id);
  if(!guarded){if(db.prepare('SELECT enabled FROM task_control_write_guard WHERE slot=1').get()?.enabled!==0)throw new Problem(409,'任务暂停写入保护未关闭');for(const sql of taskControlGuardSql){const name=/CREATE TRIGGER (\w+)/.exec(sql)[1];if(db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").get(name)?.sql!==sql)throw new Problem(409,'任务暂停写入保护缺失或改变：'+name);}guarded=true;}
  const key=JSON.stringify([record.id,value.requestId]);if(seen.has(key)){if(!isDeepStrictEqual(seen.get(key),value))throw new Problem(409,'同一任务暂停回执被后续修订改变：'+record.id);continue;}seen.set(key,value);
  const basis=read(db,record.id,value.basisRev),event=read(db,record.id,value.basisRev+1),receipt=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(identity(value.requestId));
  const body={id:record.id,expected:value.basisRev,action:value.action,actor:value.actor,reason:value.reason,requestId:value.requestId};let result;try{result=JSON.parse(receipt.result);}catch{}
  if(basis?.kind!=='tasks'||basis.state==='已完成'||!event||!isDeepStrictEqual(event.taskControl,value)||!isDeepStrictEqual(content(event),content(basis))||taskPaused(basis)===(value.action==='pause')||receipt?.digest!==hash(body)||!isDeepStrictEqual(result?.task,event))throw new Problem(409,'任务暂停回执与原状态或请求不符：'+record.id);
 }
}
