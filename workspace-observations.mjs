import {existsSync,openSync,closeSync,readSync,fstatSync} from 'node:fs';
import {connect} from './store.mjs';
import {feedbackInbox,sameTaskInput} from './workspace-feedback.mjs';
import {loadConfig} from './instance.mjs';
import {taskObservations} from './task-observations.mjs';

export function readObservationLedger(file,maxBytes=2*1024*1024){
  if(!existsSync(file))return {events:[],invalidLines:[],truncated:false,duplicates:0};
  const descriptor=openSync(file,'r');let text,truncated;
  try{const stat=fstatSync(descriptor),size=Math.min(stat.size,maxBytes),bytes=Buffer.alloc(size);readSync(descriptor,bytes,0,size,stat.size-size);text=bytes.toString('utf8');truncated=stat.size>size;if(truncated)text=text.slice(text.indexOf('\n')+1);}finally{closeSync(descriptor);}
  const seen=new Set(),events=[],invalidLines=[];let duplicates=0;
  const business=new Set(['artifact-attached','asset-choice-saved','record-saved','feedback-saved','feedback-verified','delivery-understood','workflow-operation','task-control','task-next']);
  for(const [index,line] of text.split('\n').entries()){
    if(!line.trim())continue;
    let event;try{event=JSON.parse(line);if(!event||typeof event.type!=='string'||typeof event.at!=='string'||!Number.isFinite(Date.parse(event.at)))throw Error();}catch{invalidLines.push(index+1);continue;}
    const identity=business.has(event.type)&&event.module&&(event.id??event.task)&&Number.isSafeInteger(event.revision)?JSON.stringify([event.type,event.module,event.id??event.task,event.revision,event.operation??'']):null;
    if(identity&&seen.has(identity)){duplicates++;continue;}if(identity)seen.add(identity);events.push(event);
  }
  return {events,invalidLines,truncated,duplicates};
}
export function workspaceObservations(sources,eventPath,{now=Date.now(),snapshot}={}){
  const ledger=readObservationLedger(eventPath),items=[],findings=[],sourceGaps=[];
  const age=at=>{const value=Date.parse(at);return Number.isFinite(value)&&now>=value?now-value:null;};
  for(const source of sources){
    if(source.adapter)continue;
    let db;
    try{if(loadConfig(source.path).projectId!==source.id)throw Error('Source identity changed');db=connect(source.path,false,true);
      for(const row of feedbackInbox(db)){
        const handling=row.handling,phase=row.phase;
        const at=phase==='已暂停'?(row.task.taskControl?.at??null):phase==='待接收'?row.createdAt:phase==='待复验'?handling.returned.at:phase==='处理中'?(handling.verified?.at??handling.receivedAt):null;
        const item={module:source.id,id:row.review.id,title:row.review.title,task:row.task?.id??row.basis?.id,taskRevision:row.task?.rev??null,phase,actor:handling?.actor??row.task?.owner??'',waitingSince:at,waitingMs:at?age(at):null,rounds:handling?.round??null,basis:row.review.refs[0],returned:handling?.returned?{task:handling.returned.task,artifact:handling.returned.artifact,at:handling.returned.at}:null,verified:handling?.verified?{choice:handling.verified.choice,at:handling.verified.at}:null};
        items.push(item);
        const problem=reason=>findings.push({module:source.id,review:row.review.id,task:item.task,title:row.review.title,reason,recovery:'由原主责核对原意见与当前交回，保留所评版本；更新后重新复验。'});
        if(phase==='待接收'&&!sameTaskInput(row.task,row.basis))problem('意见所评任务已有后续修订，接收前需核对当前依据。');
        if(phase==='待复验'&&!row.verifiable)problem('执行者登记交回后，任务又有更新；旧复验不能直接套用。');
        if(!item.actor&&['待接收','处理中','待复验'].includes(phase))problem('该事项尚未登记实际主责入口。');
      }
    }catch{sourceGaps.push(source.id);}finally{db?.close();}
  }
  const phases=['待接收','处理中','待复验','已暂停','已复验','旧流程已关闭'];
  const taskFlow=taskObservations(snapshot);
  return {...ledger,taskFlow,coverage:'当前本机工作台事件与登记实例的原反馈回执；原生只读文档不推断接收或执行状态',capturedAt:new Date(now).toISOString(),flow:{items,counts:Object.fromEntries(phases.map(phase=>[phase,items.filter(item=>item.phase===phase).length])),findings,sourceGaps,coverage:'仅已登记的需要修改意见；阶段等待为墙钟，不等于人工或模型活跃时间'},cost:{modelApi:'not_connected',apiCalls:'unknown',tokens:'unknown',bill:'unknown',humanMinutes:'unknown',modelActiveMs:'unknown',coverage:'其他Agent/聊天成本未接入；不根据页面停留或任务等待推算'},impact:'实际收益待同题对照'};
}
