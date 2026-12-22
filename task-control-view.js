import {taskPaused,legacyTaskPause} from '/task-state.mjs';
export function taskControlView({escape,button,api,notice,refresh,render,currentModule,state,drafts}){
 const dialog=document.createElement('dialog');dialog.className='workbench-dialog task-control-dialog';dialog.setAttribute('aria-label','暂停或恢复任务');document.body.append(dialog);let current,opening=false,openedRequest;
 const latest=()=>currentModule().tasks.find(row=>row.id===current?.task.id);
 const info=model=>({id:model.task.id,kind:'tasks',baseRev:model.baseRev,title:(model.action==='pause'?'暂停 · ':'恢复 · ')+model.task.title.slice(0,450),data:{action:model.action,reason:model.reason,actor:model.actor,requestId:model.requestId}});
 function html(module,task){
  if(task.kind==='native-task'||task.nativeRun||task.nativeTask)return '';
  const control=task.taskControl,paused=taskPaused(task),legacy=legacyTaskPause(task),allowed=module.writableKinds?.includes('tasks')&&task.state!=='已完成'&&!legacy;
  if(!paused&&!control&&!allowed)return '';
  return `<section class="task-control-status"><div class="summary-head"><h2>${paused?'任务已暂停':'任务推进'}</h2>${allowed?button(paused?'恢复此任务':'暂停此任务','task-control-open',`data-id="${escape(task.id)}" data-control="${paused?'resume':'pause'}"`,'text-button'):''}</div>${paused?`<p class="source-text">${escape(control?.reason??'原来源以阶段文字记录暂停，恢复条件请向原主责核对。')}</p><p class="small muted">原进度：${escape(task.state)}${task.phase&&task.phase!=='已暂停'?' / 制作阶段：'+escape(task.phase):''}${control?' / '+escape(control.actor)+' · '+escape(new Date(control.at).toLocaleString('zh-CN')):''}</p>`:control?`<p class="small muted">已解除暂停。当前进度：${escape(task.state)}。恢复不会启动聊天或自动验收。</p>`:''}${legacy?'<p class="small muted">请原主责先核对旧阶段记录；这里不推测原先的制作阶段。</p>':''}</section>`;
 }
 function capture(){if(!current||current.pending)return;current.reason=dialog.querySelector('[name=reason]').value;current.actor=dialog.querySelector('[name=actor]').value;current.ctx.save(info(current),text=>{if(current?.status?.isConnected)current.status.textContent=text;});}
 function sync(problem){
  if(!current||!dialog.open)return;if(problem){current.message.textContent='来源暂不可读，输入保留，恢复连接后再核对。';current.submit.disabled=true;return;}const task=latest(),changed=task?.rev!==current.baseRev,compatible=currentModule().id===current.module.id&&currentModule().writableKinds?.includes('tasks')&&task&&task.state!=='已完成'&&!legacyTaskPause(task)&&taskPaused(task)===(current.action==='resume');
  current.message.textContent=!task?'当前任务暂不可读，输入已保留。':changed?'任务已有新版（修订 '+task.rev+'），请核对后再操作。':'';current.rebase.hidden=!changed||!compatible;current.submit.disabled=current.pending||changed||!compatible;
 }
 function close(){if(current?.pending)return;capture();current?.ctx.flush(current.task.id,current.baseRev);dialog.close();const opener=current?.opener;current=null;(opener?.isConnected?opener:document.querySelector('#main'))?.focus({preventScroll:true});}
 async function open(module,task,action,opener){
  if(opening||dialog.open||!module.writableKinds?.includes('tasks')||task.state==='已完成'||legacyTaskPause(task))return;
  opening=true;try{
   const ctx=drafts(module);await ctx.load();if(currentModule().id!==module.id)return;let stored=ctx.latest(task.id)?.draft;
   if(stored&&task.taskControl?.requestId===stored.data.requestId){const applied=stored.data.action;await ctx.finish(task.id,stored.baseRev,stored.data.requestId);stored=null;if(applied===action){notice('已取回这次操作的原回执，未重复暂停或恢复。');return;}}
   if(stored&&stored.data.action!==action)stored=null;
   const model={module,task,ctx,action,baseRev:stored?.baseRev??task.rev,reason:stored?.data.reason??'',actor:stored?.data.actor??'工作台使用者',requestId:stored?.data.requestId??crypto.randomUUID(),pending:false,opener};current=model;
   dialog.innerHTML=`<form><header class="editor-heading"><h2>${action==='pause'?'暂停任务':'恢复任务'}</h2><p>${escape(task.title)}</p></header><p class="small muted">${action==='pause'?'暂停后保留原进度、交付与历史，推进和交回须先恢复。':'恢复只解除暂停，原依赖、领取与验收条件继续有效。不会启动聊天。'}</p><fieldset><label class="field">操作署名<input name="actor" required maxlength="180" value="${escape(model.actor)}"></label><label class="field">${action==='pause'?'暂停原因或恢复条件':'恢复说明（可选）'}<textarea name="reason" aria-label="${action==="pause"?"暂停原因或恢复条件":"恢复说明（可选）"}" maxlength="2000" ${action==='pause'?'required':''}>${escape(model.reason)}</textarea></label></fieldset><p data-control-status role="status" class="small muted">${stored?'已恢复本机草稿 · 原依据 '+stored.baseRev:''}</p><p data-control-message class="form-error" role="alert"></p><button type="button" data-rebase hidden>按当前任务重新核对</button><div class="form-actions"><button type="button" data-cancel>取消并保留输入</button><button type="submit" class="primary">${action==='pause'?'确认暂停':'确认恢复'}</button></div></form>`;
   model.submit=dialog.querySelector('[type=submit]');model.message=dialog.querySelector('[data-control-message]');model.status=dialog.querySelector('[data-control-status]');model.rebase=dialog.querySelector('[data-rebase]');dialog.querySelector('[data-cancel]').onclick=close;dialog.querySelector('fieldset').oninput=capture;
   model.rebase.onclick=async()=>{capture();const task=latest(),old=model.baseRev;if(!task)return;model.baseRev=task.rev;model.task=task;model.requestId=crypto.randomUUID();await ctx.changeBasis(old,info(model),text=>model.status.textContent=text);sync();};
   dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();if(model.submit.disabled)return;capture();model.pending=true;model.submit.disabled=true;dialog.querySelector('fieldset').disabled=true;
    try{await ctx.flush(model.task.id,model.baseRev);await api('/api/task-control',{module:module.id,id:task.id,expected:model.baseRev,...info(model).data});await ctx.finish(task.id,model.baseRev,model.requestId);model.pending=false;dialog.close();current=null;await refresh();render();notice(action==='pause'?'任务已暂停，原进度与交付保留。':'已解除暂停，请沿原任务继续。');(opener?.isConnected?opener:document.querySelector('#main'))?.focus({preventScroll:true});}
    catch(error){model.pending=false;dialog.querySelector('fieldset').disabled=false;model.message.textContent=error.message+'；原输入保留。';model.submit.disabled=false;}
   };
   dialog.oncancel=event=>{event.preventDefault();close();};dialog.showModal();sync();dialog.querySelector('[name=reason]').focus();
  }finally{opening=false;}
 }
 async function mount(){sync();if(current||opening||!['task','review'].includes(state.page)||!new URLSearchParams(location.search).get('formDraft'))return;const module=currentModule();if(!module.writableKinds?.includes('tasks'))return;const ctx=drafts(module);await ctx.load();const requested=ctx.requested();if(!requested||requested.slot===openedRequest)return;const task=module.tasks.find(row=>row.id===requested.draft.id);if(!task)return;openedRequest=requested.slot;await open(module,task,requested.draft.data.action);}
 return {html,open,sync,mount,isOpen:()=>dialog.open};
}
