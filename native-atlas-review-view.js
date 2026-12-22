const fields=['decision','scope','note','actor'];
const identity=data=>JSON.stringify([data.module,data.assetId,data.sourceRev]);
export function nativeAtlasReviewView({state,currentModule,drafts,api,refresh,render,escape,notice,button,navigation,heading}){
  const models=new Map();let focus;
  const key=(module,id)=>JSON.stringify([module.id,id]);
  const onPage=model=>['review','task'].includes(state.page)&&state.module===model.module.id&&state.task===model.taskId;
  const item=model=>currentModule().id===model.module.id?currentModule().tasks.find(task=>task.id===model.taskId&&task.nativeAtlas):null;
  const modelFor=(module,taskId)=>{const id=key(module,taskId);if(!models.has(id))models.set(id,{module,taskId,ready:false,busy:false,message:'',restored:false});return models.get(id);};
  const info=model=>({id:identity(model.data),kind:'reviews',baseRev:0,title:'原资源意见 · '+model.title.slice(0,470),data:{...model.data}});
  const fresh=(module,task)=>({module:module.id,taskId:task.id,sourceRev:task.rev,accessRevision:module.atlasReview.accessRevision,assetId:task.originalId,versionId:task.atlasCandidate.id,versionKey:task.atlasCandidate.key,decision:'revise',scope:'',note:'',actor:'',requestId:crypto.randomUUID(),submitted:false});
  function status(model,text){if(onPage(model)){const node=document.querySelector('#native-atlas-draft-status');if(node)node.textContent=text;}}
  function remember(model){if(model?.ready&&model.data&&!model.receipt)model.ctx.save(info(model),text=>status(model,text));}
  function capture(){
    const module=currentModule(),model=models.get(key(module,state.task)),form=document.querySelector('#native-atlas-form');
    if(!form||!model?.ready||model.busy||model.receipt||model.data.submitted)return;
    const changed=fields.some(name=>model.data[name]!==form.elements[name].value);for(const name of fields)model.data[name]=form.elements[name].value;
    const active=document.activeElement;if(form.contains(active)&&active.name)focus={model,name:active.name,start:active.selectionStart,end:active.selectionEnd};
    if(changed)remember(model);
  }
  function receipt(model){const result=model.receipt;return `<section class="atlas-save-receipt" role="status"><h2>意见已保存到原目录</h2><p>所评版本 ${escape(result.versionId)} · ${escape({adopted:'采用',revise:'需修改',rejected:'不采用'}[result.decision])}</p><p class="small muted">${result.decision==='adopted'?'该候选已完成本轮审阅。':'原意见可由主责继续处理。'}主责接收与执行情况沿原记录核对。</p><details><summary>原保存回执</summary><ul>${result.originalReviewIds.map(id=>'<li>'+escape(id)+'</li>').join('')}</ul><p class="small hash">目录摘要 ${escape(result.catalogRevision)}</p></details></section>`;}
  function panel(module,task){
    const model=modelFor(module,task?.id??state.task);model.module=module;
    if(!model.ready)return module.atlasReview||new URLSearchParams(location.search).has('formDraft')?'<section class="atlas-review-root panel"><div class="panel-body"><p role="status">正在读取本机审阅草稿…</p></div></section>':'';
    if(model.receipt){const newer=task?.atlasCandidate.key!==model.receipt.versionKey&&task?.sourceStatus==='producer-review';return `<section class="atlas-review-root panel form-panel">${receipt(model)}${newer?'<p>当前已有另一候选，旧回执不适用于它。</p><button type="button" data-atlas-fresh>审阅当前候选</button>':''}</section>`;}
    if(!model.data)return model.message?'<section class="atlas-review-root panel form-panel"><p role="alert">'+escape(model.message)+'</p><button type="button" data-atlas-reload>重新读取草稿</button></section>':'';
    const data=model.data,changed=task?.rev!==data.sourceRev||module.atlasReview?.accessRevision!==data.accessRevision,compatible=Boolean(task?.sourceStatus==='producer-review'&&module.atlasReview),retry=data.submitted&&module.atlasReview?.accessRevision===data.accessRevision,blocked=model.busy||(!retry&&(changed||!compatible));
    return `<section class="atlas-review-root panel form-panel"><form id="native-atlas-form"><header><div><h2>${data.submitted?'核对保存结果':'审阅当前候选'}</h2><p class="small muted">所评版本 ${escape(data.versionId)}</p></div><button type="button" data-atlas-refresh class="text-button" ${model.busy?'disabled':''}>核对来源</button></header>${changed?'<p class="notice-line">候选或保存范围已变化。旧输入仍保留，请核对后再用于当前候选。</p>':''}<fieldset ${model.busy||data.submitted?'disabled':''}><label>审阅结论<select name="decision" aria-label="审阅结论"><option value="revise" ${data.decision==='revise'?'selected':''}>需修改</option><option value="adopted" ${data.decision==='adopted'?'selected':''}>采用</option><option value="rejected" ${data.decision==='rejected'?'selected':''}>不采用</option></select></label><label>审阅范围<input name="scope" aria-label="审阅范围" required maxlength="1000" value="${escape(data.scope)}"></label><label>具体意见<textarea name="note" aria-label="具体意见" maxlength="12000" ${data.decision!=='adopted'?'required':''}>${escape(data.note)}</textarea></label><label>审阅署名<input name="actor" aria-label="审阅署名" required maxlength="100" value="${escape(data.actor)}"></label></fieldset><p id="native-atlas-draft-status" class="small muted" role="status">${model.restored?'已恢复本机草稿 · 原版本 '+escape(data.versionId):''}</p><p class="form-error" role="alert">${escape(model.message)}</p>${data.submitted?'<p class="small muted">本次输入已固定。继续核对沿同一请求，不会另发一份意见。</p>':''}<div class="form-actions"><button type="submit" class="primary" ${blocked?'disabled':''}>${model.busy?'正在核对并保存…':data.submitted?'核对原保存结果':'保存审阅意见'}</button>${changed&&compatible&&!model.busy?'<button type="button" data-atlas-fresh>开始本版新审阅</button><button type="button" data-atlas-rebase>核对后将意见用于当前候选</button>':''}</div><p class="source-info">意见保存在原资源目录，关联本次版本。</p></form></section>`;
  }
  function missing(module,taskId){
    if(!module.nativeDrafts)return '';
    const model=modelFor(module,taskId);
    if(!module.atlasReview&&!model.data&&!model.receipt&&!new URLSearchParams(location.search).has('formDraft'))return '';
    return button('‹ 返回模块进度','go',navigation('module-progress',module.id),'text-button back-link')+heading(model.title?escape(model.title):'原候选暂不可用',escape(module.name))+panel(module,null);
  }
  async function beginCurrent(model,reuse=false){
    capture();await refresh();const module=currentModule(),task=item(model);
    if(!onPage(model)||!module.atlasReview||task?.sourceStatus!=='producer-review')return;
    const previous=model.data??{};model.data={...fresh(module,task),actor:previous.actor??'',...(reuse?{scope:previous.scope??'',note:previous.note??''}:{})};model.receipt=null;model.message='';model.restored=false;model.title=task.title;remember(model);await model.ctx.flush(identity(model.data),0);render();
  }
  async function save(model,form){
    if(model.busy||!form.reportValidity())return;capture();model.data.submitted=true;remember(model);model.busy=true;model.message='';render();
    try{
      if(!await model.ctx.flush(identity(model.data),0))throw Error('草稿尚未写入本机，本次未发送意见；输入仍保留');
      const {submitted,...input}=model.data,result=await api('/api/native-atlas-review',input);
      if(result.status!=='saved'){model.message=result.reason??'原保存结果尚未确认，请保留输入后继续核对';return;}
      model.receipt=result;await model.ctx.finish(identity(model.data),0,model.data.requestId);await refresh();
      if(!onPage(model))notice('原资源意见已保存，可回原候选查看回执。');
    }catch(error){model.message=error.message+'；原输入和请求编号已保留。';}
    finally{model.busy=false;if(onPage(model))render();}
  }
  async function mount(){
    const module=currentModule();if(!['review','task'].includes(state.page)||!module.nativeDrafts||!document.querySelector('.atlas-review-root'))return;
    const model=modelFor(module,state.task);model.module=module;
    if(!model.ready&&!model.loading){
      model.loading=true;model.ctx=drafts(module);
      try{
        await model.ctx.load();if(!onPage(model))return;
        const task=item(model),requested=model.ctx.requested(),stored=requested?.draft.data.taskId===model.taskId?requested:model.ctx.find(row=>row.draft.data.taskId===model.taskId);
        model.title=task?.title??stored?.draft.title.replace(/^原资源意见 · /,'')??'';model.data=stored?{...stored.draft.data}:task?.sourceStatus==='producer-review'&&module.atlasReview?fresh(module,task):null;model.restored=Boolean(stored);model.ready=true;
      }catch(error){model.message='本机草稿暂不可读：'+error.message;model.ready=true;}
      finally{model.loading=false;if(onPage(model))render();}return;
    }
    const form=document.querySelector('#native-atlas-form');
    if(form){form.oninput=()=>{form.elements.note.required=form.elements.decision.value!=='adopted';capture();};form.onchange=form.oninput;form.onsubmit=event=>{event.preventDefault();save(model,form);};}
    const refreshButton=document.querySelector('[data-atlas-refresh]');if(refreshButton)refreshButton.onclick=async()=>{capture();refreshButton.disabled=true;try{await refresh();if(onPage(model))render();}catch(error){model.message=error.message;if(onPage(model))render();}};
    for(const node of document.querySelectorAll('[data-atlas-rebase],[data-atlas-fresh]'))node.onclick=()=>beginCurrent(model,node.hasAttribute('data-atlas-rebase')).catch(error=>{model.message=error.message;if(onPage(model))render();});
    const reload=document.querySelector('[data-atlas-reload]');if(reload)reload.onclick=()=>{model.ready=false;model.message='';render();};
    if(focus?.model===model){const node=form?.elements[focus.name];if(node&&document.activeElement===document.body){node.focus({preventScroll:true});if(typeof node.setSelectionRange==='function'&&focus.start!==null)try{node.setSelectionRange(focus.start,focus.end);}catch{}}focus=null;}
  }
  return {panel,missing,mount,capture};
}
