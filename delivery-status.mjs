import {createHash,randomUUID} from 'node:crypto';
import {read,save,Problem} from './store.mjs';

export function registerDelivery(db,catalog,task) {
  const id='delivery:'+createHash('sha256').update(task.id+':'+task.rev).digest('hex').slice(0,32);
  if(read(db,id))return read(db,id);
  return save(db,catalog,{id,kind:'knowledge',expected:0,requestId:randomUUID(),patch:{
    title:task.title,owner:task.owner,
    note:JSON.stringify({type:'delivery',taskId:task.id,version:task.artifact.name,artifact:task.artifact,deliveredAt:new Date().toISOString()}),
    refs:[{id:task.id,rev:task.rev}]
  }});
}

// Attention belongs to the task, separately from completion or acceptance.
export function deliveryDetails(db,id) {
  const record=read(db,id);
  let details;try {details=JSON.parse(record?.note);}catch{}
  const task=details?.taskId&&read(db,details.taskId);
  if(record?.kind!=='knowledge'||details?.type!=='delivery'||task?.kind!=='tasks'||!record.refs.some(ref=>ref.id===task.id))throw new Problem(404,'交付来源或关联任务不可用');
  return {record,details,task};
}

export function acknowledgeDelivery(db,catalog,input) {
  if(!input||typeof input.deliveryId!=='string'||!Number.isSafeInteger(input.deliveryRev)||input.deliveryRev<1||typeof input.requestId!=='string'||!input.requestId.trim()||input.requestId.length>150)throw new Problem(400,'需要交付身份、修订及唯一请求标识');
  const digest=createHash('sha256').update(JSON.stringify(['delivery-understood',input.deliveryId,input.deliveryRev])).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try {
    const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(input.requestId);
    if(prior) {
      if(prior.digest!==digest)throw new Problem(409,'此请求标识已用于其他改动');
      db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true};
    }
    const {record,task}=deliveryDetails(db,input.deliveryId);
    if(record.rev!==input.deliveryRev)throw new Problem(409,'交付已有新版，请重新查看后确认');
    const existing=task.deliveryAcknowledgements??[];
    const known=existing.find(item=>item.id===record.id&&item.rev===record.rev);
    const acknowledgement=known??{id:record.id,rev:record.rev,at:new Date().toISOString()};
    const resultTask=known?task:save(db,catalog,{
      id:task.id,kind:'tasks',expected:task.rev,requestId:randomUUID(),
      patch:{deliveryAcknowledgements:[...existing,acknowledgement]}
    },{deliveryAcknowledgement:true});
    const result={task:resultTask,acknowledgement,replayed:Boolean(known)};
    db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(input.requestId,digest,JSON.stringify(result));
    db.exec('COMMIT');return result;
  } catch(error) {if(db.isTransaction)db.exec('ROLLBACK');throw error;}
}
