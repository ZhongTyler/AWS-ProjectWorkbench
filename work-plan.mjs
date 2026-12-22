export function validMinutes(value){return Number.isSafeInteger(value)&&value>=0&&value<=10000000;}
export function validateNeeds(id,needs,get){
  if(!Array.isArray(needs)||needs.length>100||new Set(needs).size!==needs.length)throw Error('前置任务清单无效');
  const visited=new Set(),pending=[...needs];
  while(pending.length){
    const key=pending.pop();
    if(key===id)throw Error('任务依赖形成循环');
    if(visited.has(key))continue;
    const row=typeof key==='string'&&get(key);
    if(!row||row.kind!=='tasks')throw Error('前置任务不存在');
    visited.add(key);pending.push(...(row.requiresDelivery??[]));
  }
}
export function dependencyStatus(task,get) {
  return (task.requiresDelivery??[]).map(id=>{
    const row=get(id);
    return {id,title:row?.title??id,rev:row?.rev,artifact:row?.artifact,
      ready:Boolean(row?.artifact&&['待确认','已完成'].includes(row.state))};
  });
}
export function teamSummary(records){
  const byId=new Map(records.map(r=>[r.id,r]));
  const tasks=records.filter(r=>r.kind==='tasks').map(r=>({...r,inputs:dependencyStatus(r,id=>byId.get(id))}));
  const budgets=records.filter(r=>r.kind==='budget'&&validMinutes(r.capacityMinutes));
  const sum=(rows,pick)=>rows.reduce((total,r)=>total+pick(r),0);
  const budget=budgets.map(b=>{
    const included=tasks.filter(t=>t.budgetId===b.id);
    const estimated=sum(included,t=>t.estimateMinutes??0),spent=sum(included,t=>t.spentMinutes??0);
    const known=included.every(t=>validMinutes(t.estimateMinutes)&&
      (!['待确认','已完成'].includes(t.state)||validMinutes(t.spentMinutes)));
    const forecast=known?sum(included,t=>['待确认','已完成'].includes(t.state)?t.spentMinutes:Math.max(t.estimateMinutes,t.spentMinutes??0)):null;
    return {id:b.id,title:b.title,rev:b.rev,capacity:b.capacityMinutes,estimated,spent,forecast,
      variance:known?forecast-b.capacityMinutes:null,missingEstimates:included.filter(t=>t.estimateMinutes===undefined).length,
      missingActuals:included.filter(t=>t.spentMinutes===undefined).length};
  });
  return {tasks,budget};
}
