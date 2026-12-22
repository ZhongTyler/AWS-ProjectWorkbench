import {teamSummary} from './work-plan.mjs';
import {taskPaused} from './task-state.mjs';
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const hours=minutes=>Number.isInteger(minutes)?(minutes/60).toLocaleString('zh-CN',{maximumFractionDigits:2})+' 小时':'待登记';
function button(label,action){const item=el('button',label);item.type='button';item.onclick=action;return item;}
function field(label,value){
  const wrap=el('label',label),input=el('input');input.type='number';input.min=0;input.max=10000000;input.step=1;input.value=value??'';
  wrap.append(input);return {wrap,input};
}
export function teamDesk(host,request,refresh,notify,options={}){
  let stamp,alive=true;const drafts=new Map(),busy=new Set();
  const canWrite=options.canWrite!==false,fileHref=options.fileHref??(row=>'/api/delivery?'+new URLSearchParams({id:row.id,rev:row.rev}));
  async function patch(row,fields,expected=row.rev,requestId=crypto.randomUUID(),privateForm=false){
    if(busy.has(row.id))return;busy.add(row.id);
    try{
      await request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,kind:row.kind,expected,requestId,patch:fields})});
      if(privateForm)await options.drafts?.finish(row.id,expected,requestId);
      drafts.delete(row.id);await refresh();if(alive)notify('已保存。');
    }catch(e){if(alive)notify(e.message);}finally{busy.delete(row.id);}
  }
  const show=function(view,module){
    if(!['owners','deps','budget'].includes(module)){host.hidden=true;stamp=null;return;}
    const relevant=view.records.filter(r=>['budget','tasks'].includes(r.kind));
    const next=JSON.stringify([module,relevant.map(r=>[r.id,r.rev])]);
    if(next===stamp)return;stamp=next;
    const active=host.contains(document.activeElement)?document.activeElement:null,focused=active?.closest('[data-task]')?.dataset.task,fieldName=active?.dataset.minutes;
    for(const detail of host.querySelectorAll('[data-task] details[open]')){const draft=drafts.get(detail.closest('[data-task]').dataset.task);if(draft)draft.open=true;}
    host.replaceChildren();host.hidden=false;
    const {tasks,budget}=teamSummary(relevant);
    if(!tasks.length&&!budget.length){host.append(el('p','尚无已登记任务。'));return;}
    if(module==='budget'){
      for(const b of budget){
        const box=el('article');box.className='team-budget';box.dataset.budget=b.id;box.append(el('h3',b.title));
        box.append(el('p','核定 '+hours(b.capacity)+' · 已登记 '+hours(b.spent)+' · 完工预计 '+hours(b.forecast)));
        const variance=b.variance===null?'预计差额待核对':b.variance>0?'预计超出 '+hours(b.variance):'预计结余 '+hours(-b.variance);
        box.append(el('p',variance));if(b.missingActuals)box.append(el('small',b.missingActuals+' 项尚未登记实际工时'));host.append(box);
      }
    }
    for(const task of tasks){
      const box=el('article');box.dataset.task=task.id;box.className='team-task';
      box.append(el('h3',task.title),el('p',(task.owner||'待指派')+' · '+(taskPaused(task)?'已暂停 / 原进度'+task.state:task.state)));if(taskPaused(task))box.append(el('p',task.taskControl?.reason??'恢复条件由原主责核对。'));
      const pending=task.inputs.filter(r=>!r.ready);
      if(module==='deps'||module==='owners'){
        for(const r of task.inputs){
          const pinned=task.claimedInputs?.find(ref=>ref.id===r.id);
          const text=pinned?'已领取修订 '+pinned.rev:r.ready?'已交回':'等待交回文件';
          box.append(el('p',r.title+' · '+text));
          if(pinned&&pinned.rev!==r.rev)box.append(el('small','前置已有修订 '+r.rev+'；本任务仍使用领取时的修订 '+pinned.rev));
          if(pinned||r.ready){
            const link=el('a','下载前置交付');link.href=fileHref({id:r.id,rev:pinned?.rev??r.rev});link.download='';box.append(link);
          }
        }
        if(task.state==='待处理'&&!taskPaused(task)&&view.config.modules.includes('tasks')&&canWrite){
          const take=button('领取任务',()=>patch(task,{state:'进行中'}));take.disabled=Boolean(pending.length);box.append(take);
        }
        if(task.artifact){const a=el('a','下载本项交付');a.href=fileHref(task);a.download=task.artifact.name;box.append(a);}
      }else{
        box.append(el('p','预计 '+hours(task.estimateMinutes)+' · 实际 '+hours(task.spentMinutes)));
        if(view.config.modules.includes('tasks')&&canWrite){
          const stored=options.drafts?.latest(task.id)?.draft;
          if(stored&&!drafts.has(task.id))drafts.set(task.id,{...stored.data,expected:stored.baseRev,open:true});
          const draft=drafts.get(task.id),details=el('details'),estimate=field('预计工时（分钟）',draft?.estimateMinutes??task.estimateMinutes),spent=field('已用工时（分钟）',draft?.spentMinutes??task.spentMinutes),status=el('p',stored?'已恢复本机草稿 · 依据事项修订 '+stored.baseRev:'');status.className='small muted';status.setAttribute('role','status');
          const savePrivate=value=>options.drafts?.save({id:task.id,kind:'tasks',baseRev:value.expected,title:'工时 · '+task.title,data:{estimateMinutes:value.estimateMinutes,spentMinutes:value.spentMinutes,requestId:value.requestId}},text=>{if(status.isConnected)status.textContent=text;});
          details.open=Boolean(draft?.open);const remember=()=>{const previous=drafts.get(task.id),value={expected:previous?.expected??task.rev,estimateMinutes:estimate.input.value,spentMinutes:spent.input.value,open:details.open,requestId:previous?.requestId??crypto.randomUUID()};if(previous&&(previous.estimateMinutes!==value.estimateMinutes||previous.spentMinutes!==value.spentMinutes))value.requestId=crypto.randomUUID();drafts.set(task.id,value);savePrivate(value);return value;};
          for(const [name,control] of [['estimateMinutes',estimate.input],['spentMinutes',spent.input]]){control.dataset.minutes=name;control.oninput=remember;}details.ontoggle=()=>{if(details.isConnected&&drafts.has(task.id))remember();};
          details.append(el('summary','登记工时'),estimate.wrap,spent.wrap,status);
          if(draft&&draft.expected!==task.rev){details.append(el('p','事项已有新修订，未提交工时保留。'));details.append(button('已核对，使用当前修订',async event=>{event.currentTarget.disabled=true;estimate.input.disabled=true;spent.input.disabled=true;const latest=drafts.get(task.id)??draft,value={...latest,expected:task.rev,requestId:crypto.randomUUID()};drafts.set(task.id,value);await options.drafts?.changeBasis(latest.expected,{id:task.id,kind:'tasks',baseRev:task.rev,title:'工时 · '+task.title,data:{estimateMinutes:value.estimateMinutes,spentMinutes:value.spentMinutes,requestId:value.requestId}});stamp=null;show(view,module);}));}
          details.append(button('保存工时',()=>{
            const fields={};for(const [key,input] of [['estimateMinutes',estimate.input],['spentMinutes',spent.input]])if(input.value!=='')fields[key]=Number(input.value);
            if(Object.keys(fields).length&&estimate.input.reportValidity()&&spent.input.reportValidity()){const value=remember();patch(task,fields,value.expected,value.requestId,true);}
          }));box.append(details);
        }
      }
      host.append(box);
    }
    if(focused&&fieldName)host.querySelector('[data-task="'+CSS.escape(focused)+'"] [data-minutes="'+fieldName+'"]')?.focus({preventScroll:true});
  };show.destroy=()=>{alive=false;};return show;
}
