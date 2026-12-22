// Business progress and a temporary execution hold are independent facts.
export const taskPaused=task=>task?.taskControl?.paused===true||task?.phase==='已暂停';
export const legacyTaskPause=task=>task?.phase==='已暂停'&&!task?.taskControl;
export const nextTargets=['user','owner','external','unknown'];
export const taskActive=task=>task?.state!=='已完成'&&!taskPaused(task)&&task?.nativeBacklog!==true;
export const taskNeedsUser=task=>taskActive(task)&&(task?.nextAction?task.nextAction.status==='current'&&task.nextAction.target==='user':!task?.taskNext&&!task?.nativeTask&&!task?.nativeRun&&task?.state==='待确认');
export function taskWorkflowState(task){
 if(taskPaused(task))return 'paused';
 if(task.state==='已完成')return 'done';
 if(task.nativeBacklog===true)return 'backlog';
 if(taskNeedsUser(task))return 'review';
 if(task.nextAction&&['outdated','invalid'].includes(task.nextAction.status)||task.state==='待确认'&&task.nextAction?.status!=='current')return 'unassigned';
 if(task.nextAction?.status==='current'&&(task.nextAction.target==='external'||task.state==='待确认'))return 'other';
 if(task.phase==='等待前置'||task.inputs?.some(input=>!input.ready))return 'waiting';
 return task.state==='待处理'?'ready':'working';
}
