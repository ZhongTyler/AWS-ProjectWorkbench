import {taskActive,taskNeedsUser,taskPaused,taskWorkflowState} from './task-state.mjs';

// Derived from the same authorised snapshot as the overview. No task, timer,
// acknowledgement, owner identity or model activity is created here.
export function taskObservations(snapshot,{limit=200}={}){
 if(!Number.isSafeInteger(limit)||limit<1||limit>1000)throw Error('任务观测范围需为1至1000项');
 if(!Array.isArray(snapshot?.modules))return {available:false,items:[],findings:[],coverage:'本响应未提供原任务投影，不能据空列表判断没有任务'};
 const counts={projected:0,active:0,done:0,paused:0,backlog:0,user:0,owner:0,external:0,unknown:0},items=[],findings=[],sources=[],goalBindings=[],seen=new Set(),duplicateTaskKeys=[];
 for(const module of snapshot.modules){
  const tasks=module.tasks??[],available=module.available===true;
  sources.push({module:module.id,name:module.name,available,projected:available?tasks.length:null,fullTaskCoverage:available&&(module.progressKnown===true||!module.adapter&&module.progressKnown!==false)?'source_contract':'unknown',definition:module.taskCoverage??(module.adapter?'仅原来源已明确投影的事项':'该实例已登记的原任务记录')});
  if(module.codexGoal)goalBindings.push({module:module.id,name:module.name});
  if(!available)continue;
  for(const task of tasks){
   const identity=JSON.stringify([module.id,task.id]);if(seen.has(identity)){duplicateTaskKeys.push({module:module.id,task:task.id});continue;}seen.add(identity);counts.projected++;
   if(taskPaused(task)){counts.paused++;continue;}if(task.state==='已完成'){counts.done++;continue;}if(task.nativeBacklog===true){counts.backlog++;continue;}if(!taskActive(task))continue;counts.active++;
   const next=task.nextAction,current=next?.status==='current',legacy=!next&&!task.taskNext&&taskNeedsUser(task),target=current&&['user','owner','external'].includes(next.target)?next.target:legacy?'user':'unknown';counts[target]++;
   const item={module:module.id,task:task.id,title:task.title,taskRevision:task.rev,state:task.state,phase:task.phase??null,category:taskWorkflowState(task),owner:task.owner??'',target,actor:current?next.actor??'':'',action:current?next.action??'':'',reason:current?next.reason??'':'',nextStatus:next?.status??(legacy?'legacy-review':'not_recorded'),basisRev:next?.basisRev??null,recordedAt:next?.recordedAt??null,origin:legacy?'原实例待确认约定':current?'原下一行动记录':'原任务及未明确的下一行动',readOnly:module.writable===false||task.readOnly===true};items.push(item);
   const problem=(code,reason,cause,recovery,verification)=>findings.push({code,module:module.id,task:task.id,title:task.title,taskRevision:task.rev,basisRev:item.basisRev,reason,cause,recovery,verification});
   if(next?.status==='outdated')problem('next-basis-outdated','下一行动依据已过时。','当前任务内容与该行动所依据的原修订不同。','原主责先核对当前任务，再从原入口重新登记下一执行者及动作。','当前原任务的nextAction.status恢复current，执行者与动作仍符合原安排。');
   if(next?.status==='invalid')problem('next-record-invalid','下一行动原记录格式待核对。','当前读取器无法解释原行动记录结构。','保全原记录及历史，由原主责核对格式和兼容读取入口。','原记录可按已登记合同读取，原依据、请求与当前行动可复核。');
   if(!String(task.owner??'').trim())problem('task-owner-missing','原任务负责人字段尚未登记。','原任务快照的负责人字段为空，不能由模块名或聊天状态补出负责人。','沿原分工约定核对责任人，再由有权执行者更新该原任务。','重读同一原任务时负责人已明确；已有下一行动仍需核对其依据。');
  }
 }
 const rank=item=>['invalid','outdated'].includes(item.nextStatus)?0:item.target==='user'?1:item.target==='external'?2:item.target==='owner'?3:4;
 items.sort((a,b)=>rank(a)-rank(b)||String(a.module).localeCompare(String(b.module))||String(a.task).localeCompare(String(b.task)));
 return {available:true,checkedAt:snapshot.checkedAt??null,counts,items:items.slice(0,limit),findings:findings.slice(0,limit),sourceCoverage:sources,goalBindings,duplicateTaskKeys,limits:{limit,totalItems:items.length,totalFindings:findings.length,itemsTruncated:items.length>limit,findingsTruncated:findings.length>limit},coverage:'同一原任务投影；下一执行者与业务状态分别呈现。不同来源的批次、条目和资源不合算完成率。未登记行动、来源失联及原任务覆盖缺口保持未知；安排时间不推算执行或等待时长'};
}
