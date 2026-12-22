import {taskPaused} from '/task-state.mjs';
export function feedbackHandlingView({escape,button,api,notice,refresh,render,drafts}){
  const models=new Map(),histories=new Map(),settling=new Set(),key=(module,id)=>module.id+':'+id;
  const parse=record=>{try{return JSON.parse(record.note);}catch{return {text:record.note};}};
  const context=module=>drafts(module);
  function model(module,review,body){
    const id=key(module,review.id);let value=models.get(id);
    if(!value){value={module,review,body,baseRev:review.rev,task:body.handling.returned.task,note:'',choice:'需要修改',finishTask:false,requestId:'verdict:'+crypto.randomUUID(),dirty:false};models.set(id,value);}
    else{value.module=module;value.review=review;value.body=body;}
    return value;
  }
  function html(module,item,history){
    histories.set(module.id,{module,history});
    return history.map(review=>{
      const body=parse(review),handling=body.handling,returned=handling?.returned,verified=handling?.verified;
      const current=models.get(key(module,review.id));if(current){current.review=review;current.body=body;}
      const phase=verified?.choice==='通过'?'复验通过':returned?'待你复验':handling?'执行者处理中':review.state==='待处理'?'意见已保存，待接收':review.state+'（原流程）';
      let form='';
      if(returned&&review.state==='待确认'&&module.writableKinds?.includes('reviews')){
        const d=model(module,review,body),current=module.tasks.find(row=>row.id===returned.task.id),stale=d.baseRev!==review.rev||d.task.rev!==returned.task.rev,paused=taskPaused(current),sourceChanged=!paused&&(module.feedback?.find(row=>row.id===review.id)?.verifiable===false||!module.feedback&&current?.rev!==returned.task.rev);
        form=`<form class="feedback-verdict" data-module="${escape(module.id)}" data-review="${escape(review.id)}" aria-label="复验处理结果 · ${escape(review.title)}"><fieldset ${d.submitting||paused?'disabled':''}><label class="field">复验意见<textarea required>${escape(d.note)}</textarea></label><div class="radio-row"><label><input type="radio" name="verdict-${escape(review.id)}" value="需要修改" ${d.choice==='需要修改'?'checked':''}>仍需修改</label><label><input type="radio" name="verdict-${escape(review.id)}" value="通过" ${d.choice==='通过'?'checked':''}>通过</label></div><label class="small"><input type="checkbox" data-finish-task ${d.finishTask?'checked':''}> 通过时同时完成当前任务</label><p class="small muted" data-verdict-status role="status">${d.restored?'已恢复本机草稿':''}</p><p class="form-error" role="alert">${escape(d.error??'')}</p>${paused?'<p class="error">任务已暂停，请先明确恢复；原复验输入保留。</p>':''}${sourceChanged?'<p class="error">任务已有更新，请执行者重新交回对应版本的处理说明；原复验输入保留。</p>':''}${stale?'<p class="error">处理记录已有新版，请核对原依据后再继续。</p>'+button('核对当前处理记录','verdict-rebase',`data-review="${escape(review.id)}" data-module="${escape(module.id)}"`,'text-button'):''}<div class="form-actions"><button class="primary" type="submit" ${stale||sourceChanged?'disabled':''}>保存复验结论</button></div></fieldset></form>`;
      }
      return `<article class="history-row feedback-handling"><strong>${escape(body.choice??review.title)} · ${escape(phase)}</strong><p class="source-text">${escape(body.text)}</p><p class="small muted">${body.reviewSource==='agent-self-review'?'Agent技术自审 / ':''}所评修订 ${review.refs[0]?.rev??'unknown'}${handling?' / '+escape(handling.actor)+'已接收':''}</p>${returned?'<div class="handling-result"><h3>执行者交回</h3><p class="source-text">'+escape(returned.summary)+'</p><p class="small muted">任务修订 '+returned.task.rev+' / 文件 '+escape(returned.artifact.slice(0,12))+'</p>'+button('查看这次交回版本','source-record',`data-id="${escape(returned.task.id)}" data-rev="${returned.task.rev}"`,'text-button')+'</div>':''}${verified?'<div class="handling-verdict"><strong>'+escape(verified.choice==='通过'?'复验通过':'上一轮仍需修改')+'</strong><p class="source-text">'+escape(verified.note)+'</p></div>':''}${form}</article>`;
    }).join('')||'<p class="muted">还没有审阅记录。</p>';
  }
  function captureForm(form){
    const value=models.get(form.dataset.module+':'+form.dataset.review);if(!value||value.submitting)return;
    if(value.skipCapture){value.skipCapture=false;return;}
    const note=form.querySelector('textarea').value,choice=form.querySelector('input[type=radio]:checked')?.value??'需要修改',finishTask=form.querySelector('[data-finish-task]').checked;
    if(value.note===note&&value.choice===choice&&value.finishTask===finishTask)return;
    Object.assign(value,{note,choice,finishTask,requestId:'verdict:'+crypto.randomUUID(),dirty:true});save(value,form);
  }
  const info=value=>({id:value.review.id,kind:'reviews',baseRev:value.baseRev,title:'复验 · '+value.review.title.slice(0,450),data:{note:value.note,choice:value.choice,finishTask:value.finishTask,task:value.task,requestId:value.requestId}});
  function save(value,form){context(value.module).save(info(value),text=>{const status=form?.querySelector('[data-verdict-status]');if(status?.isConnected)status.textContent=text;});}
  function restore(moduleId){
    let changed=false;
    const shown=histories.get(moduleId);
    for(const review of shown?.history??[]){const verified=parse(review).handling?.verified,row=context(shown.module).latest(review.id),token=moduleId+':'+review.id+':'+row?.draft.baseRev+':'+verified?.requestId;
      if(verified?.requestId&&row?.draft.data.requestId===verified.requestId&&!settling.has(token)){settling.add(token);context(shown.module).finish(review.id,row.draft.baseRev,verified.requestId).catch(error=>notice(error.message));}
    }
    for(const value of models.values())if(value.module.id===moduleId&&!value.dirty&&!value.submitting){const row=context(value.module).latest(value.review.id);if(row&&row.rev!==value.storedRev){Object.assign(value,{...row.draft.data,baseRev:row.draft.baseRev,storedRev:row.rev,restored:true});changed=true;}}
    if(changed&&document.querySelector('.feedback-verdict')){document.querySelectorAll('.feedback-verdict').forEach(form=>{const value=models.get(form.dataset.module+':'+form.dataset.review);if(value)value.skipCapture=true;});render();}
  }
  function mount(){
    document.querySelectorAll('.feedback-verdict').forEach(form=>{
      form.oninput=()=>captureForm(form);form.onchange=()=>captureForm(form);
      form.onsubmit=async event=>{
        event.preventDefault();captureForm(form);if(!form.reportValidity())return;
        const value=models.get(form.dataset.module+':'+form.dataset.review);if(!value||value.submitting)return;
        const original={...value},requestId=original.requestId,ctx=context(original.module);value.submitting=true;
        form.querySelectorAll('input,textarea,button').forEach(control=>control.disabled=true);
        try{save(original,form);await ctx.flush(original.review.id,original.baseRev);await api('/api/feedback-verify',{module:original.module.id,id:original.review.id,expected:original.baseRev,taskExpected:original.task.rev,choice:original.choice,note:original.note,finishTask:original.finishTask,requestId});await ctx.finish(original.review.id,original.baseRev,requestId);if(models.get(key(original.module,original.review.id))?.requestId===requestId)models.delete(key(original.module,original.review.id));await refresh();render();notice('复验结论已写回原意见。');}
        catch(error){value.submitting=false;value.error=error.message;render();}
      };
      form.querySelector('[data-action=verdict-rebase]')?.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();captureForm(form);const value=models.get(form.dataset.module+':'+form.dataset.review);if(!value)return;
        const old=value.baseRev;value.baseRev=value.review.rev;value.task=value.body.handling.returned.task;value.requestId='verdict:'+crypto.randomUUID();value.dirty=true;await context(value.module).changeBasis(old,info(value));render();notice('已切换到当前处理记录，请重新核对后保存。');
      });
    });
  }
  return {html,mount,restore,capture:()=>document.querySelectorAll('.feedback-verdict').forEach(captureForm)};
}
