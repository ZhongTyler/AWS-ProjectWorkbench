import {projectProgress,states} from './progress.mjs';
import {recordHref} from './record-view.js';

const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
function button(label,run){const b=element('button',label);b.type='button';b.onclick=run;return b;}
function choice(label,options,value,change){
  const wrap=element('label',label),select=element('select');
  select.setAttribute('aria-label',label);
  for(const [id,title] of options)select.add(new Option(title,id));
  select.value=value;select.onchange=()=>change?.(select.value);wrap.append(select);return {wrap,select};
}
const counter=c=>'共 '+c.total+' 项 · '+c.byState['已完成']+' 项已验收 · '+c.byState['待确认']+' 项待确认 · '+c.blocked+' 项受阻';
export function progressDesk(host,request,refresh,notify,open,options={}){
  let filters=options.filters??{},stamp='',drag=null,current;
  const href=(project,id,rev)=>options.recordHref?.(project,id,rev)??recordHref(project,id,rev);
  const prepareDialog=dialog=>{if(options.dialogClass)dialog.className=options.dialogClass;};
  async function write(task,patch){
    return request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      id:task.id,kind:task.kind,expected:task.rev,requestId:crypto.randomUUID(),patch})});
  }
  async function move(task,state){
    if(task.state===state)return;
    try{await write(task,{state});await refresh();notify('任务已移至'+state+'。');}
    catch(error){notify(error.message);}
  }
  function classify(task,goals){
    const dialog=element('dialog'),form=element('form'),heading=element('h3','安排任务 · '+task.title);
    prepareDialog(dialog);dialog.setAttribute('aria-label','安排任务');const feedback=element('p');feedback.setAttribute('role','status');
    const inherited=!Object.hasOwn(task,'milestoneId');
    const goal=choice('里程碑',[...(inherited?[['@inherit','沿用已有引用']]:[]),['','未指定'],...goals.map(g=>[g.id,g.title])],inherited?'@inherit':task.milestoneId);
    const priority=choice('优先级',[['','常规'],['优先','优先'],['稍后','稍后']],task.priority==='常规'?'':task.priority??'');
    const textField=(label,k)=>{const wrap=element('label',label),input=element('input');input.value=task[k]??'';input.maxLength=80;wrap.append(input);return {wrap,input};};
    const phase=textField('阶段','phase'),area=textField('工作模块','area'),submit=element('button','保存安排');submit.type='submit';
    const close=button('取消',()=>dialog.close());form.append(heading,goal.wrap,priority.wrap,phase.wrap,area.wrap,feedback,submit,close);
    dialog.append(form);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;submit.disabled=true;
      const patch={priority:priority.select.value,phase:phase.input.value.trim(),area:area.input.value.trim()};
      if(goal.select.value!=='@inherit')patch.milestoneId=goal.select.value;
      try{await write(task,patch);dialog.close();await refresh();}
      catch(error){
        feedback.textContent=error.message;
        try{await refresh();}catch{}
        const latest=current.records.find(r=>r.id===task.id);
        if(latest&&latest.rev!==task.rev){
          const name=goals.find(g=>g.id===latest.milestoneId)?.title??'沿用引用或未指定';
          feedback.textContent+='。当前：'+[name,latest.phase,latest.area,latest.priority||'常规'].filter(Boolean).join(' / ');
          const review=button('已核对新版，保留本次填写',()=>{task=latest;review.remove();submit.disabled=false;});
          feedback.append(review);
        }else submit.disabled=false;
      }
    };
  }
  return function render(view,module,force=false){
    current=view;
    if(!['tasks','goals'].includes(module)){stamp='';drag=null;return false;}
    const key=JSON.stringify([view.config.projectId,module,view.config.modules,view.records.map(r=>[r.id,r.rev]),filters]);
    if(stamp===key&&!force)return true;stamp=key;host.replaceChildren();
    const all=projectProgress(view.records),result=projectProgress(view.records,filters),canMove=options.canWrite!==false&&view.config.modules.includes('tasks');
    function update(k,value){filters={...filters,[k]:value};options.onFilters?.(filters);render(view,module,true);}
    if(module==='goals'){
      for(const goal of all.goals){
        const section=element('article');section.className='wb-milestone';
        section.append(button(goal.title,()=>open(goal)),element('p',counter(goal.counts)));
        if(goal.note)section.append(element('p',goal.note));
        if(goal.nextJudgment)section.append(element('p','下一次判断：'+goal.nextJudgment));
        const edit=button('编辑下一次判断',()=>{
          const dialog=element('dialog'),form=element('form'),label=element('label','下一次判断'),field=element('textarea'),message=element('p'),save=element('button','保存判断');
          field.value=goal.nextJudgment??'';label.append(field);save.type='submit';
          form.append(label,save,button('取消',()=>dialog.close()),message);dialog.append(form);document.body.append(dialog);
          prepareDialog(dialog);dialog.setAttribute('aria-label','编辑下一次判断');dialog.onclose=()=>dialog.remove();dialog.showModal();
          form.onsubmit=async e=>{
            e.preventDefault();save.disabled=true;
            try{await write(goal,{nextJudgment:field.value.trim()});dialog.close();await refresh();}
            catch(error){message.textContent=error.message;save.disabled=false;}
          };
        });if(options.canWrite!==false)section.append(edit);
        for(const t of all.tasks.filter(t=>t.milestones.includes(goal.id))){
          const detail=t.waiting.length?'等待 '+t.waiting.map(d=>d.title).join('、'):t.state;
          const a=element('a',t.title+' · '+(t.owner||'未指派')+' · '+detail);a.href=href(view.config.projectId,t.id,t.rev);section.append(a);
        }
        host.append(section);
      }
      if(!all.goals.length)host.append(element('p','还没有里程碑。'));
      return true;
    }
    const bar=element('div');bar.className='wb-board-filters';
    const filterOptions=(key)=>[...new Set(all.tasks.map(t=>t[key]).filter(Boolean))].sort().map(value=>[value,value]);
    for(const [key,label,values] of [['goal','里程碑',all.goals.map(g=>[g.id,g.title])],['owner','负责人',filterOptions('owner')],['phase','阶段',filterOptions('phase')],['area','工作模块',filterOptions('area')]]){
      if(filters[key]&&!values.some(([id])=>id===filters[key]))values.push([filters[key],filters[key]]);
      bar.append(choice(label,[['','全部'],...values],filters[key]??'',id=>update(key,id)).wrap);
    }
    host.append(bar,element('p',counter(result.counts)));
    const board=element('div');board.className='wb-kanban';host.append(board);
    for(const state of states){
      const lane=element('section');lane.dataset.lane=state;
      lane.append(element('h3',state+' · '+result.counts.byState[state]));board.append(lane);
      lane.ondragover=e=>{if(drag&&canMove)e.preventDefault();};
      lane.ondrop=e=>{e.preventDefault();if(drag&&canMove)move(drag,state);drag=null;};
      for(const task of result.tasks.filter(t=>t.state===state)){
        const card=element('article');card.dataset.task=task.id;card.className='wb-task';card.draggable=canMove&&!task.paused;
        card.ondragstart=e=>{drag=task;e.dataTransfer.setData('text/plain',task.id);};card.ondragend=()=>{drag=null;};
        card.append(button(task.title,()=>open(task)),element('small',[task.owner||'未指派',task.phase,task.area,task.priority].filter(Boolean).join(' · ')));
        if(task.paused)card.append(element('p','已暂停 · '+(task.taskControl?.reason??'恢复条件由原主责核对')));
        if(task.waiting.length)card.append(element('p','受阻 · 等待 '+task.waiting.map(t=>t.title).join('、')));
        if(task.artifact){const a=element('a','下载 '+task.artifact.name);a.href=options.fileHref?.(task)??('/api/delivery?'+new URLSearchParams({id:task.id,rev:task.rev}));a.download=task.artifact.name;card.append(a);}
        for(const ref of task.evidence){
          const link=element('a',ref.title+' · 修订 '+ref.rev);link.href=href(view.config.projectId,ref.id,ref.rev);card.append(link);
        }
        if(canMove){
          const menu=element('details');menu.append(element('summary','任务操作'),button('安排任务',()=>classify(task,all.goals)));
          for(const target of task.paused?[]:view.transitions[state])menu.append(button('移至'+target,()=>move(task,target)));card.append(menu);
        }
        lane.append(card);
      }
    }
    return true;
  };
}
