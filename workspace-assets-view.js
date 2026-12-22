import {beaconDesk} from '/beacon-view.js';
import {harborDesk} from '/harbor-view.js';

export function assetViews({state,escape,button,api,notice,currentModule,refresh,render,openSourceRecord,go,drafts}){
  const sessions=new Map();let beacon,harbor,epoch=0,retained,liveKey;
  const signature=s=>JSON.stringify([s.selected,s.purpose,s.note,s.selectedChoice??0]);
  const records=module=>[...module.tasks,...module.documents,...module.reviews];
  function session(module){
    if(!sessions.has(module.id)){let saved;try{saved=JSON.parse(localStorage.getItem('wb-asset-choice:'+module.id));}catch{}
      sessions.set(module.id,{selected:Array.isArray(saved?.selected)?saved.selected.filter(ref=>ref&&typeof ref.id==='string'&&ref.id&&Number.isSafeInteger(ref.rev)&&ref.rev>0).filter((ref,index,rows)=>rows.findIndex(item=>item.id===ref.id&&item.rev===ref.rev)===index).slice(0,2):[],purpose:typeof saved?.purpose==='string'?saved.purpose.slice(0,500):'',note:typeof saved?.note==='string'?saved.note.slice(0,4000):'',choices:new Map(),key:crypto.randomUUID(),upload:null,error:''});}
    return sessions.get(module.id);
  }
  const personal=module=>module.writable?drafts?.context(module,'asset-choice','compare'):null;
  function remember(module){const s=session(module);s.selectedChoice=Math.min(s.selectedChoice??0,Math.max(0,s.selected.length-1));s.userChanged=true;try{localStorage.setItem('wb-asset-choice:'+module.id,JSON.stringify({selected:s.selected,purpose:s.purpose,note:s.note}));}catch{}
    s.privateBasis??=s.selected[0]?{id:s.selected[0].id,rev:s.selected[0].rev}:undefined;
    const inputSignature=signature(s);if(s.lastInputSignature!==inputSignature){s.key=crypto.randomUUID();s.lastInputSignature=inputSignature;}
    if(s.privateBasis)personal(module)?.save({id:s.privateBasis.id,kind:'reviews',baseRev:s.privateBasis.rev,title:'资源比较 · '+(s.purpose||module.name).slice(0,480),data:{selected:s.selected.map(ref=>({id:ref.id,rev:ref.rev,head:ref.head??ref.rev})),purpose:s.purpose,note:s.note,selectedChoice:s.selectedChoice??0,key:s.key,requestId:'asset-choice:'+s.key}},text=>{if(currentModule().id===module.id){const status=document.querySelector('#asset-review-status');if(status)status.textContent=text;}});
  }
  function uploadState(module,kind){const s=session(module);s.uploadStates??=new Map();if(!s.uploadStates.has(kind))s.uploadStates.set(kind,{target:null,file:null,title:'',requestId:'artifact:'+crypto.randomUUID(),loaded:false,ticket:0});return s.uploadStates.get(kind);}
  const uploadContext=(module,kind)=>module.writable?drafts?.context(module,'artifact-upload',kind):null;
  function uploadHtml(module,kind){const u=uploadState(module,kind),target=u.target;return `<details class="artifact-upload" ${target||u.title||u.file?'open':''}><summary>登记${kind==='assets'?'资源原件':kind==='builds'?'构建文件':'接入产物'}</summary><form id="artifact-form" data-target="${escape(target?target.id+':'+target.rev:'new')}"><label class="field">显示名称<input name="title" maxlength="500" value="${escape(u.title)}"></label><label class="field">原件（最大16 MiB）<input name="file" type="file" ${u.file?'':'required'}></label>${u.file?`<p class="small muted private-upload-file">已暂存 ${escape(u.file.name)} · ${Math.ceil(u.file.size/1024)} KB <a href="${escape(drafts.fileUrl(module,u.file.key))}" download>下载核对</a>。尚未登记为项目原件。</p>`:''}<p class="small muted">${target?.rev?'为 '+escape(target.title)+' 新增修订 '+(target.rev+1)+'；原修订保留。':'文件先保全在本机私有库，确认后写入本项目原记录。'}</p><div class="form-actions"><button type="submit" ${u.pending?'disabled':''}>保存原件</button>${target?.rev?button('取消新增修订','asset-upload-reset'):''}</div><p role="status" id="artifact-status">${escape(u.status??'')}</p></form></details>`;}
  function bindUpload(host,module,kind,active){
    const form=host.querySelector('#artifact-form');if(!form)return;const u=uploadState(module,kind),context=uploadContext(module,kind),status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
    form.elements.file.required=!u.file;
    if(u.file){const info=form.querySelector('.private-upload-file')??document.createElement('p');info.className='small muted private-upload-file';info.innerHTML=`已暂存 ${escape(u.file.name)} · ${Math.ceil(u.file.size/1024)} KB <a href="${escape(drafts.fileUrl(module,u.file.key))}" download>下载核对</a>。尚未登记为项目原件。`;if(!info.isConnected)form.querySelector('.form-actions').before(info);}
    const setStatus=text=>{u.status=text;if(status.isConnected)status.textContent=text;};
    const ensureTarget=()=>u.target??=( {id:'asset-'+crypto.randomUUID(),kind,rev:0,title:u.title} );
    const remember=()=>{const target=ensureTarget();form.dataset.target=target.id+':'+target.rev;context?.save({id:target.id,kind,baseRev:target.rev,title:'原件登记 · '+(u.title||u.file?.name||kind).slice(0,480),data:{title:u.title,file:u.file,requestId:u.requestId}},setStatus);};
    async function stage(file){
      const ticket=++u.ticket;u.pending=true;submit.disabled=true;u.selectedFile=file;setStatus('正在保全所选文件…');ensureTarget();
      try{const meta=await drafts.stageFile(module,file);if(ticket!==u.ticket||uploadState(module,kind)!==u)return;u.file=meta;u.requestId='artifact:'+crypto.randomUUID();remember();await context?.flush(u.target.id,u.target.rev);u.pending=false;if(active())render();}
      catch(error){setStatus('文件尚未保全：'+error.message+'。请保留原文件；重载后需重新选择。');}
      finally{if(ticket===u.ticket){u.pending=false;submit.disabled=false;}}
    }
    form.elements.title.oninput=()=>{u.title=form.elements.title.value;u.requestId='artifact:'+crypto.randomUUID();remember();};
    form.elements.file.onchange=()=>{const file=form.elements.file.files[0];if(file)stage(file);};
    form.onsubmit=async event=>{
      event.preventDefault();if(u.pending)return;
      if(!u.file){const file=form.elements.file.files[0]??u.selectedFile;if(!file){setStatus('请选择原件。');return;}await stage(file);return;}
      u.title=form.elements.title.value;const target=ensureTarget(),metadata=u.file,request={id:target.id,kind,expected:target.rev,requestId:u.requestId,title:u.title||u.file.name,name:u.file.name};submit.disabled=true;form.querySelectorAll('input').forEach(input=>input.disabled=true);remember();
      try{await context?.flush(target.id,target.rev);const content=await drafts.base64(await drafts.fileBlob(module,metadata));await api('/api/workspace-artifact',{module:module.id,record:{...request,content}});await context?.finish(target.id,target.rev,request.requestId);if(uploadState(module,kind)===u&&u.target===target&&u.requestId===request.requestId)session(module).uploadStates.set(kind,{target:null,file:null,title:'',requestId:'artifact:'+crypto.randomUUID(),loaded:true,ticket:0});await refresh();if(active())render();notice('原件已保存，原修订保留。');}
      catch(error){setStatus(error.message+'。暂存原件和草稿保留。');}
      finally{submit.disabled=false;form.querySelectorAll('input').forEach(input=>input.disabled=false);}
    };
  }
  const url=(path,module,record)=>path+'?'+new URLSearchParams({module:module.id,id:record.id,rev:record.rev});
  const file=(module,row)=>url('/api/workspace-file',module,row);
  const image=(module,row)=>`<div class="asset-image"><img alt="${escape(row.title)}，修订 ${row.rev}" src="${url('/api/workspace-media',module,row)}" loading="lazy"><p class="asset-image-error" hidden>未能内嵌预览，可下载原件查阅。</p></div>`;
  function html(module,kind){
    const s=session(module),all=records(module),rows=all.filter(row=>kind==='builds'?row.kind==='builds'&&row.artifact:kind==='installs'?row.kind==='installs'&&row.artifact:row.kind==='assets'&&row.artifact);
    const applicable=['assets','compare','builds','installs'].includes(kind);
    const harbor=module.moduleConfig?.demo&&module.preset==='game-play'&&(['builds','reviews'].includes(kind)||kind==='goals'&&module.tasks.some(row=>row.id.startsWith('harbor-feedback:')&&row.state==='待确认'));
    const beaconExample=module.moduleConfig?.demo&&all.some(row=>row.id==='beacon-build')&&['assets','compare','installs'].includes(kind);
    if(!applicable&&!harbor)return '';
    const uploadKind=kind==='compare'?'assets':kind,canUpload=kind!=='compare'&&module.writableKinds?.includes(uploadKind)&&['assets','builds','installs'].includes(uploadKind);
    const choices=s.selected.map(ref=>({ref,row:s.choices.get(ref.id+':'+ref.rev)}));
    const history=module.reviews.flatMap(row=>{try{const note=JSON.parse(row.note);return note.type==='asset-review'?[{row,note}]:[];}catch{return [];}});
    const gallery=`<div class="asset-gallery">${rows.map(row=>`<article class="asset-card">${/\.(png|jpe?g|gif|webp)$/i.test(row.artifact.name)?image(module,row):'<div class="asset-file-symbol">'+escape(row.artifact.name.split('.').pop().toUpperCase())+'</div>'}<div class="asset-card-body"><h3>${escape(row.title)}</h3><p class="small muted">修订 ${row.rev} / ${escape(row.artifact.name)} / ${Math.ceil(row.artifact.size/1024)} KB</p><div class="asset-actions"><a href="${file(module,row)}" download>下载原件</a>${button('历史修订','asset-history',`data-id="${escape(row.id)}"`,'text-button')}${kind==='assets'||kind==='compare'?button(s.selected.some(ref=>ref.id===row.id&&ref.rev===row.rev)?'移出比较':'加入比较','asset-select',`data-id="${escape(row.id)}" data-rev="${row.rev}"`):''}${/\.html?$/i.test(row.artifact.name)?button('试玩此修订','artifact-preview',`data-id="${escape(row.id)}" data-rev="${row.rev}" data-hash="${row.artifact.hash}"`):''}${canUpload&&row.kind===uploadKind?button('上传新修订','asset-upload-version',`data-id="${escape(row.id)}"`,'text-button'):''}</div></div></article>`).join('')||'<p class="empty">尚无登记原件。可在此登记，或由Agent交回原件。</p>'}</div>`;
    return `<div id="asset-desk" class="asset-desk">${harbor?'<section id="modern-harbor" class="special-desk"></section>':''}${beaconExample?'<section id="modern-beacon" class="special-desk"></section>':''}${applicable?`${canUpload?uploadHtml(module,uploadKind):''}${kind==='compare'?(rows.length?`<details class="asset-candidate-picker" ${choices.length?'':'open'}><summary>选择其他候选（${rows.length}）</summary>${gallery}</details>`:''):(beaconExample&&!rows.length?'':gallery)}${kind==='assets'&&s.selected.length?`<div class="asset-selection-bar"><span>已选 ${s.selected.length} 版</span>${button('打开版本比较','asset-compare-open','','primary')}</div>`:''}${kind==='compare'&&(!beaconExample||rows.length||choices.length)?`<section class="asset-compare"><div class="section-heading"><h3>所选版本</h3><span class="small muted">${choices.length} / 2 版</span></div><div class="asset-pair">${choices.map(({ref,row},index)=>row?`<article><h4>${escape(row.title)} / 修订 ${row.rev}</h4>${/\.(png|jpe?g|gif|webp)$/i.test(row.artifact.name)?image(module,row):'<p>该类型通过下载原件查阅。</p>'}<a href="${file(module,row)}" download>下载所选修订</a>${button('移出','asset-remove',`data-index="${index}"`,'text-button')}${all.find(item=>item.id===ref.id)?.rev!==ref.head?`<p class="error">当前事项已有新版，比较保留所选修订。${button('已核对，保留所选修订','asset-recheck',`data-index="${index}"`)}</p>`:''}</article>`:`<p>${escape(s.error||'正在读取所选修订…')}</p>`).join('')||'<p class="muted">从上方选择两版，也可选择同一资源的不同修订。</p>'}</div>${choices.length&&module.writableKinds?.includes('reviews')?`<form id="asset-review-form" data-selection="${escape(s.selected.map(ref=>ref.id+':'+ref.rev).join('|'))}"><label class="field">使用位置或用途<input name="purpose" required maxlength="500" value="${escape(s.purpose)}" placeholder="例如：港口远景的信标"></label><label class="field">选择版本<select name="selected" aria-label="选择版本">${choices.map(({row},i)=>`<option value="${i}" ${s.selectedChoice===i?'selected':''}>${escape(row?.title??'正在读取')} / 修订 ${s.selected[i].rev}</option>`).join('')}</select></label><label class="field">选型意见<textarea name="note" aria-label="选型意见" maxlength="4000">${escape(s.note)}</textarea></label><button type="submit" class="primary" ${choices.some(({row})=>!row)||s.lastSaved===signature(s)||s.savingChoice?'disabled':''}>保存用途选择</button><p class="small muted">写入原审阅记录并固定候选修订；实际接入由产物与验证记录另行说明。</p><p id="asset-review-status" role="status"></p></form>`:''}</section>`:''}${history.length?`<section class="asset-review-history"><h3>已保存的用途选择</h3>${history.slice(-6).reverse().map(({row,note})=>button(`<span>${escape(note.purpose)}<small>${escape(note.comment)}</small></span><span>审阅修订 ${row.rev}</span>`,'asset-open-review',`data-id="${escape(row.id)}" data-rev="${row.rev}"`,'file-row')).join('')}</section>`:''}${s.preview&&s.previewArea===kind?`<section class="artifact-player"><h3>固定修订试玩</h3><p>${escape(s.previewRecord?.title)} / 修订 ${s.previewRecord?.rev}</p><iframe class="native-play" title="已登记构建试玩" sandbox="allow-scripts allow-same-origin" allow="fullscreen" referrerpolicy="no-referrer" src="${escape(s.preview)}"></iframe>${button('全屏试玩','native-fullscreen','','text-button')}<p class="small muted">独立本机来源；适用于自包含HTML，依赖外部文件的构建需沿项目原入口运行。</p></section>`:''}`:''}</div>`;
  }
  async function mount(){
    const token=++epoch;let host=document.querySelector('#asset-desk');
    if(!host){beacon?.destroy();beacon=null;harbor=null;retained=null;liveKey=null;return;}
    const module=currentModule(),s=session(module),kind=state.area;
    if(!s.privateLoaded&&personal(module)){
      await personal(module).load();if(token!==epoch)return;s.privateLoaded=true;
      const stored=personal(module).current()?.draft;
      if(stored&&!s.userChanged){Object.assign(s,stored.data,{privateBasis:{id:stored.id,rev:stored.baseRev}});s.lastInputSignature=signature(s);render();return;}
    }
    const uploadKind=kind==='compare'?'assets':kind,u=uploadState(module,uploadKind),privateUpload=uploadContext(module,uploadKind);
    if(['assets','builds','installs'].includes(kind)&&!u.loaded&&privateUpload){u.loaded=true;const stored=privateUpload.current()?.draft;if(stored){Object.assign(u,{target:{id:stored.id,kind:stored.kind,rev:stored.baseRev,title:stored.data.title},file:stored.data.file,title:stored.data.title,requestId:stored.data.requestId});render();return;}}
    const key=[module.id,kind,module.preset,module.writableKinds?.join(',')].join('/'),stamp=JSON.stringify([records(module).map(row=>[row.id,row.rev]),s.selected,[...s.choices.keys()],u.target?.id,u.target?.rev,u.file?.key,s.preview,s.error]);
    if(retained?.key===key){
      if(retained.stamp===stamp){host.replaceWith(retained.node);host=retained.node;}
      else{
        for(const selector of ['#modern-beacon','#modern-harbor','.artifact-player']){const old=retained.node.querySelector(selector),next=host.querySelector(selector);if(old&&next&&(selector!=='.artifact-player'||old.querySelector('iframe')?.src===next.querySelector('iframe')?.src))next.replaceWith(old);}
        for(const [selector,attribute] of [['#artifact-form','target'],['#asset-review-form','selection']]){const old=retained.node.querySelector(selector),next=host.querySelector(selector);if(old&&next&&old.dataset[attribute]===next.dataset[attribute])next.replaceWith(old);}
      }
    }else{beacon?.destroy();beacon=null;harbor=null;}
    liveKey=key;host.dataset.context=key;host.dataset.stamp=stamp;retained=null;
    const active=()=>liveKey===key&&state.page==='module-area'&&state.module===module.id;
    const special=(path,input)=>{
      const source=new URL(path,location.origin),operation=source.pathname.slice('/api/'.length);
      if(operation==='record')return api('/api/workspace-record?'+new URLSearchParams({module:module.id,...Object.fromEntries(source.searchParams)}));
      if(input)return api('/api/workspace-special',{module:module.id,operation,data:JSON.parse(input.body)});
      return api('/api/workspace-special?'+new URLSearchParams({module:module.id,operation,...Object.fromEntries(source.searchParams)}));
    };
    const view={config:{projectId:module.id,preset:module.preset,demo:module.moduleConfig?.demo,modules:module.enabledModules},records:records(module)};
    if(host.querySelector('#modern-beacon')){beacon??=beaconDesk(host.querySelector('#modern-beacon'),special,notice,{canWrite:module.writableKinds?.includes('reviews'),recordHref:row=>'?'+new URLSearchParams({page:'document',variant:state.variant,module:module.id,document:row.id,rev:row.rev}),fileHref:row=>file(module,row)});beacon(view,kind);}
    if(host.querySelector('#modern-harbor')){harbor??=harborDesk(host.querySelector('#modern-harbor'),special,notice,async()=>{await refresh();if(active())render();},{drafts:module.writable?drafts?.context(module,'harbor-capture','builds'):null,canWrite:module.writableKinds?.includes('tasks'),mediaHref:path=>'/api/workspace-special?'+new URLSearchParams({module:module.id,operation:'harbor-image',...Object.fromEntries(new URL(path,location.origin).searchParams)})});harbor(view,kind);}
    if(!host.dataset.errorsBound)host.addEventListener('error',event=>{const image=event.target;if(image.matches?.('.asset-image img')){image.hidden=true;image.nextElementSibling.hidden=false;}},true);host.dataset.errorsBound='true';
    bindUpload(host,module,uploadKind,active);
    const review=host.querySelector('#asset-review-form');
    if(review)for(const [index,option] of [...review.elements.selected.options].entries()){const ref=s.selected[index],row=ref&&s.choices.get(ref.id+':'+ref.rev);if(row)option.textContent=row.title+' / 修订 '+ref.rev;}
    if(review){review.querySelector('[type=submit]').disabled=s.savingChoice||s.lastSaved===signature(s)||s.selected.some(ref=>!s.choices.has(ref.id+':'+ref.rev));review.oninput=()=>{s.purpose=review.elements.purpose.value;s.note=review.elements.note.value;s.selectedChoice=Number(review.elements.selected.value);remember(module);review.querySelector('[role=status]').textContent='';review.querySelector('[type=submit]').disabled=s.lastSaved===signature(s);};review.onsubmit=async event=>{event.preventDefault();const submit=review.querySelector('[type="submit"]');if(submit.disabled)return;submit.disabled=true;s.savingChoice=true;s.purpose=review.elements.purpose.value;s.note=review.elements.note.value;s.selectedChoice=Number(review.elements.selected.value);const submittedKey=s.key,submittedSignature=signature(s),submittedBasis=s.privateBasis&&{...s.privateBasis};
      try{await api('/api/workspace-asset-review',{module:module.id,review:{id:'asset-review:'+submittedKey,expected:0,requestId:'asset-choice:'+submittedKey,purpose:review.elements.purpose.value,note:review.elements.note.value,candidates:s.selected,selected:Number(review.elements.selected.value)}});const unchanged=signature(s)===submittedSignature;if(unchanged){if(submittedBasis)await personal(module)?.finish(submittedBasis.id,submittedBasis.rev,'asset-choice:'+submittedKey);s.privateBasis=null;try{localStorage.removeItem('wb-asset-choice:'+module.id);}catch{}}s.lastSaved=submittedSignature;if(s.key===submittedKey)s.key=crypto.randomUUID();s.savingChoice=false;await refresh();if(active())render();notice(unchanged?'用途选择已保存。':'原选择已保存，当前改动仍未提交。');}catch(error){review.querySelector('[role="status"]').textContent=error.message;}finally{s.savingChoice=false;submit.disabled=s.lastSaved===signature(s);}};}
    const pending=s.selected.filter(ref=>!s.choices.has(ref.id+':'+ref.rev));
    if(pending.length){await Promise.all(pending.map(async ref=>{try{const row=await api('/api/workspace-record?'+new URLSearchParams({module:module.id,id:ref.id,rev:ref.rev}));s.choices.set(ref.id+':'+ref.rev,row);}catch(error){s.error=error.message;}}));if(token===epoch&&pending.some(ref=>s.choices.has(ref.id+':'+ref.rev)))render();}
  }
  async function checksum(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('');}
  async function action(action,target){
    const module=currentModule(),s=session(module),row=records(module).find(row=>row.id===target.dataset.id);
    if(['asset-select','asset-upload-version','asset-open-review','asset-history','artifact-preview'].includes(action)&&!row)throw Error('该原件当前不可用，请重新核对来源。');
    if(action==='asset-compare-open'){state.area='compare';go('module-area',module.id);
    }else if(action==='asset-select'){
      const at=s.selected.findIndex(ref=>ref.id===row.id&&ref.rev===Number(target.dataset.rev));if(at>=0)s.selected.splice(at,1);else{if(s.selected.length===2)return notice('最多同时比较两版，请先移出一版。');s.selected.push({id:row.id,rev:row.rev,head:row.rev});s.choices.set(row.id+':'+row.rev,row);}remember(module);render();
    }else if(action==='asset-remove'){s.selected.splice(Number(target.dataset.index),1);remember(module);render();
    }else if(action==='asset-recheck'){const ref=s.selected[Number(target.dataset.index)],current=records(module).find(row=>row.id===ref.id);if(current)ref.head=current.rev;remember(module);render();const status=document.querySelector('#asset-review-status');if(status)status.textContent='';
    }else if(action==='asset-upload-version'){const u=uploadState(module,row.kind);Object.assign(u,{target:row,title:row.title,file:null,selectedFile:null,requestId:'artifact:'+crypto.randomUUID(),loaded:true});render();document.querySelector('.artifact-upload').open=true;document.querySelector('#artifact-form input[type="file"]').focus();
    }else if(action==='asset-upload-reset'){s.uploadStates?.delete(state.area);uploadState(module,state.area).loaded=true;render();
    }else if(action==='asset-open-review'){await openSourceRecord(module.id,row.id,Number(target.dataset.rev));
    }else if(action==='asset-history'){
      const token=epoch,result=await api('/api/workspace-artifact-history?'+new URLSearchParams({module:module.id,id:row.id}));if(token!==epoch)return;
      const dialog=document.createElement('dialog');dialog.className='workbench-dialog';dialog.setAttribute('aria-label','资源历史');dialog.innerHTML=`<h2>${escape(row.title)}的原件修订</h2><div class="artifact-history">${result.rows.map((item,index)=>`<div><span>修订 ${item.rev} / ${escape(item.artifact.name)}</span><a href="${file(module,item)}" download>下载</a><button data-history="${index}">加入比较</button></div>`).join('')}</div><button data-close>关闭</button>`;document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.querySelectorAll('[data-history]').forEach(button=>button.onclick=()=>{const picked=result.rows[Number(button.dataset.history)];if(s.selected.some(ref=>ref.id===picked.id&&ref.rev===picked.rev))return notice('该修订已在比较中。');if(s.selected.length>=2)return notice('最多同时比较两版，请先移出一版。');s.selected.push({id:picked.id,rev:picked.rev,head:result.current});s.choices.set(picked.id+':'+picked.rev,picked);remember(module);dialog.close();render();const picker=document.querySelector('.asset-candidate-picker');if(picker&&s.selected.length===2)picker.open=false;});dialog.showModal();
    }else if(action==='artifact-preview'){const token=epoch,result=await api('/api/workspace-preview',{module:module.id,id:row.id,rev:Number(target.dataset.rev),hash:target.dataset.hash});if(token===epoch){s.preview=result.url;s.previewArea=state.area;s.previewRecord=result;render();}}
  }
  return {html,mount,action,capture:()=>{const node=document.querySelector('#asset-desk');retained=node?{node,key:node.dataset.context,stamp:node.dataset.stamp}:null;},destroy:()=>{epoch++;beacon?.destroy();beacon=null;}};
}
