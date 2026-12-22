import {teamSummary} from './work-plan.mjs';
import {taskPaused} from './task-state.mjs';

export const states=['待处理','进行中','待确认','已完成'];
const rank={'优先':0,'常规':1,'':1,'稍后':2};
export function projectProgress(records,filters={}){
  const goals=records.filter(row=>row.kind==='goals'),byId=new Map(records.map(row=>[row.id,row]));
  const all=teamSummary(records).tasks.map(task=>{
    const inherited=goals.filter(goal=>goal.refs.some(ref=>ref.id===task.id)||task.refs.some(ref=>ref.id===goal.id)).map(goal=>goal.id);
    const milestones=Object.hasOwn(task,'milestoneId')?(task.milestoneId?[task.milestoneId]:[]):inherited;
    for(const goal of goals)if(goal.gateTask===task.id&&!milestones.includes(goal.id))milestones.push(goal.id);
    const waiting=task.state==='待处理'?task.inputs.filter(input=>!input.ready):[];
    const refs=[...task.refs];
    if(task.milestoneId&&task.milestoneRev&&!refs.some(ref=>ref.id===task.milestoneId&&ref.rev===task.milestoneRev))refs.push({id:task.milestoneId,rev:task.milestoneRev});
    return {...task,paused:taskPaused(task),milestones,waiting,evidence:refs.map(ref=>({...ref,title:byId.get(ref.id)?.title??ref.id}))};
  });
  const tasks=all.filter(t=>(!filters.goal||t.milestones.includes(filters.goal))&&
    (!filters.owner||t.owner===filters.owner)&&(!filters.phase||t.phase===filters.phase)&&(!filters.area||t.area===filters.area));
  tasks.sort((a,b)=>(rank[a.priority??'']-rank[b.priority??''])||a.title.localeCompare(b.title,'zh-CN')||a.id.localeCompare(b.id));
  function counts(rows){
    return {total:rows.length,blocked:rows.filter(t=>t.waiting.length).length,byState:Object.fromEntries(states.map(s=>[s,rows.filter(t=>t.state===s).length]))};
  }
  return {scope:filters,counts:counts(tasks),goals:goals.map(goal=>({...goal,counts:counts(all.filter(t=>t.milestones.includes(goal.id)))})),tasks};
}
