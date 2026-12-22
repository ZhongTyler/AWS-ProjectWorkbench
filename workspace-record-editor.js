const fields=['title','owner','state','note'];
export function recordEditor({api,escape,notice,changed,afterSave}){
  const dialog=document.createElement('dialog');dialog.className='workbench-dialog record-editor';dialog.setAttribute('aria-label','编辑事项');document.body.append(dialog);
  const cache=new Map(),ready=new Map(),versions=new Map(),loading=new Map();let current;
  const endpoint=module=>'/private-drafts/'+encodeURIComponent(module.id)+'?'+new URLSearchParams({module:module.id});
  const key=(module,slot)=>'wb-record-draft:'+module.id+':'+slot;
  const patch=()=>Object.fromEntries(fields.map(field=>[field,dialog.querySelector('[name="'+field+'"]').value]));
  const body=(s,value)=>({id:s.base.id,kind:s.base.kind,baseRev:s.base.rev,patch:value});
  const status=(s,text)=>{if(current===s)dialog.querySelector('[role="status"]').textContent=text;};
  const local=(s,value)=>{try{localStorage.setItem(key(s.module,s.slot),JSON.stringify({slot:s.slot,rev:s.rev,draft:body(s,value)}));}catch{}};
  const forget=s=>{try{localStorage.removeItem(key(s.module,s.slot));}catch{}};
  function notify(module){changed?.(module.id);}
  async function loadActual(module){
    if(!module.writable||module.adapter)return [];
    const version=versions.get(module.id)??0;
    const rows=await api(endpoint(module)),all=new Map(rows.map(row=>[row.slot,row]));
    try{for(let i=0;i<localStorage.length;i++){const name=localStorage.key(i);if(!name?.startsWith('wb-record-draft:'+module.id+':'))continue;const row=JSON.parse(localStorage.getItem(name));if(row?.draft&&row.slot)all.set(row.slot,{...row,local:true});}}catch{}
    if(version!==(versions.get(module.id)??0))return cache.get(module.id)??[];
    cache.set(module.id,[...all.values()]);notify(module);return cache.get(module.id);
  }
  function load(module){if(loading.has(module.id))return loading.get(module.id);const promise=loadActual(module).finally(()=>loading.delete(module.id));loading.set(module.id,promise);return promise;}
  function initialize(module){if(!ready.has(module.id))ready.set(module.id,load(module).catch(error=>{ready.delete(module.id);throw error;}));return ready.get(module.id);}
  function queue(s,value){s.pending=value;s.dirty=true;local(s,value);versions.set(s.module.id,(versions.get(s.module.id)??0)+1);const rows=cache.get(s.module.id)??[];cache.set(s.module.id,[{slot:s.slot,rev:s.rev,draft:body(s,value),local:true},...rows.filter(row=>row.slot!==s.slot)]);notify(s.module);clearTimeout(s.timer);status(s,'正在暂存草稿…');s.timer=setTimeout(()=>flush(s),180);}
  function flush(s){
    clearTimeout(s.timer);
    s.tail=s.tail.then(async()=>{
      if(s.done||!s.pending)return;
      await initialize(s.module);
      while(s.pending&&!s.done){const value=s.pending;s.pending=null;
        try{
          let result;
          try{result=await api(endpoint(s.module),{slot:s.slot,expected:s.rev,draft:body(s,value)});}
          catch(error){if(error.status!==409)throw error;forget(s);s.slot=crypto.randomUUID();s.rev=0;local(s,value);await load(s.module);result=await api(endpoint(s.module),{slot:s.slot,expected:0,draft:body(s,value)});}
          versions.set(s.module.id,(versions.get(s.module.id)??0)+1);s.rev=result.rev;if(s.pending)local(s,s.pending);else forget(s);const rows=cache.get(s.module.id)??[];cache.set(s.module.id,[{...result,draft:body(s,value)},...rows.filter(row=>row.slot!==s.slot)]);notify(s.module);status(s,s.pending?'正在暂存更新…':'草稿已保存在本机');
        }catch(error){s.pending??=value;status(s,'草稿尚未写入本机：'+error.message+'。可下载备份。');break;}
      }
    }).catch(error=>{status(s,'草稿暂存失败：'+error.message+'。可下载备份。');});return s.tail;
  }
  function download(module,draft){
    const data={format:'workbench-private-draft-1',project:module.id,draft},a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='工作台草稿.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function restoreFocus(s){
    if(dialog.open)return;
    const replacement=document.querySelector('.wb-task[data-task="'+CSS.escape(s.base.id)+'"]>button')??document.querySelector('[data-action="draft-open"][data-slot="'+CSS.escape(s.slot)+'"]')??document.querySelector('#main');
    const target=s.opener?.isConnected&&s.opener.getClientRects().length&&!s.opener.closest('dialog')?s.opener:replacement;
    target?.focus({preventScroll:true});
  }
  function dismiss(){
    const s=current;if(!s||s.saving)return;
    if(s.dirty&&!s.done){queue(s,patch());flush(s);}current=null;dialog.close();restoreFocus(s);
  }
  function options(s){
    const control=dialog.querySelector('[name="state"]');control.replaceChildren();
    const states=s.base.rev?[s.base.state,...(s.base.taskControl?.paused?[]:s.module.transitions?.[s.base.state]??[])]:['待处理'];
    for(const value of states)control.add(new Option(value,value));
  }
  function fill(s,value){options(s);for(const field of fields){const node=dialog.querySelector('[name="'+field+'"]');node.value=value[field]??'';if(field==='state'&&!node.value)node.value=s.base.state;}}
  function comparison(s,latest){
    const target=dialog.querySelector('.record-conflict');target.replaceChildren();
    const h=document.createElement('h3');h.textContent='来源已有新版：原依据 '+s.base.rev+' → 当前 '+latest.rev;target.append(h);
    const table=document.createElement('table'),head=document.createElement('tr');for(const text of ['字段','原依据','当前版本','我的改动']){const cell=document.createElement('th');cell.textContent=text;head.append(cell);}table.append(head);
    const values=patch();for(const field of fields){const row=document.createElement('tr');for(const text of [({title:'标题',owner:'负责人',state:'状态',note:'正文'})[field],s.base[field],latest[field],values[field]]){const cell=document.createElement('td'),pre=document.createElement('pre');pre.textContent=text??'';cell.append(pre);row.append(cell);}table.append(row);}target.append(table);
    const rebase=document.createElement('button');rebase.type='button';rebase.textContent='按当前修订继续编辑';rebase.onclick=()=>{
      const own=patch(),merged={};for(const field of fields)merged[field]=own[field]===(s.base[field]??'')?(latest[field]??''):own[field];
      s.base=latest;fill(s,merged);target.replaceChildren();dialog.querySelector('[type="submit"]').disabled=false;queue(s,patch());status(s,'已以当前修订为依据，请核对合并后的字段再保存。');
    };target.append(rebase);dialog.querySelector('[type="submit"]').disabled=true;
  }
  async function open(module,row,stored){
    if(dialog.open)return;
    const kind=stored?.draft.kind??row?.kind;
    if(!module.writableKinds?.includes(kind)||row?.id?.startsWith('rfile:')||row?.origin)return notice('该事项请从原来源修订。');
    await initialize(module);
    let base=row?.rev?row:{id:stored?.draft.id??row?.id??'item-'+crypto.randomUUID(),kind,rev:0,title:'',owner:'',state:'待处理',note:''};
    if(stored?.draft.baseRev)base=await api('/api/workspace-record?'+new URLSearchParams({module:module.id,id:stored.draft.id,rev:stored.draft.baseRev}));
    const s={module,base,slot:stored?.slot??crypto.randomUUID(),rev:stored?.rev??0,tail:Promise.resolve(),pending:null,dirty:false,done:false,opener:document.activeElement};current=s;
    const title=module.moduleCatalog.modules[kind]??kind;
    dialog.innerHTML=`<form><header class="editor-heading"><h2>${base.rev?'编辑':'新建'}${escape(title)}</h2><span class="small muted">${escape(module.name)} / ${base.rev?'依据修订 '+base.rev:'尚未建项'}</span></header><label class="field">标题<input name="title" required maxlength="500"></label><div class="editor-fields"><label class="field">负责人<input name="owner" maxlength="500"></label><label class="field">状态<select name="state" aria-label="状态"></select></label></div><label class="field">正文<textarea name="note" maxlength="30000" rows="9"></textarea></label><div class="record-conflict"></div><p class="editor-status" role="status"></p><div class="form-actions"><button type="button" data-editor="backup">下载草稿备份</button><button type="button" data-editor="close">关闭并保留草稿</button><button type="submit" class="primary">保存事项</button></div></form>`;
    fill(s,stored?.draft.patch??base);dialog.showModal();
    dialog.querySelector('form').oninput=()=>queue(s,patch());
    dialog.querySelector('[data-editor="backup"]').onclick=()=>download(module,body(s,patch()));
    dialog.querySelector('[data-editor="close"]').onclick=dismiss;
    dialog.querySelector('form').onsubmit=async event=>{
      event.preventDefault();const submit=dialog.querySelector('[type="submit"]');if(submit.disabled)return;submit.disabled=true;s.saving=true;dialog.querySelectorAll('input,select,textarea,[data-editor=close]').forEach(node=>node.disabled=true);queue(s,patch());await flush(s);
      const record={id:s.base.id,kind:s.base.kind,expected:s.base.rev,patch:patch()};
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record)));record.requestId='edit:'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
      try{
        const result=await api('/api/workspace-save',{module:module.id,record});s.done=true;clearTimeout(s.timer);s.pending=null;await s.tail;
        if(s.rev)try{await api(endpoint(module),{slot:s.slot,expected:s.rev,draft:null});versions.set(module.id,(versions.get(module.id)??0)+1);cache.set(module.id,(cache.get(module.id)??[]).filter(row=>row.slot!==s.slot));forget(s);notify(module);}catch{notice('事项已保存，原草稿仍保留供核对。');}
        current=null;dialog.close();try{await afterSave(module,result);notice('已保存 · 修订 '+result.rev);}catch{notice('事项已保存，页面暂未更新。恢复连接后请刷新核对。');}restoreFocus(s);
      }catch(error){status(s,error.message+'。草稿已保留。');submit.disabled=false;
        if(error.status===409)try{const latest=await api('/api/workspace-record?'+new URLSearchParams({module:module.id,id:s.base.id}));if(latest.rev!==s.base.rev)comparison(s,latest);}catch{}
      }finally{if(current===s&&!s.done){s.saving=false;dialog.querySelectorAll('input,select,textarea,[data-editor=close]').forEach(node=>node.disabled=false);}}
    };
  }
  dialog.oncancel=event=>{event.preventDefault();dismiss();};
  dialog.onclose=()=>{const s=current;if(!s)return;if(s.dirty&&!s.done){queue(s,patch());flush(s);}current=null;restoreFocus(s);};
  function list(module,extra={count:0,html:''}){
    if((!module.writable||module.adapter)&&!module.nativeDrafts)return '';
    const rows=cache.get(module.id)??[];
    const count=rows.length+extra.count;
    return `<details class="editor-drafts"><summary>我的未交草稿${count?'（'+count+'）':''}</summary><div>${rows.map(row=>`<div class="draft-row"><button data-action="draft-open" data-slot="${escape(row.slot)}" ${!module.writableKinds?.includes(row.draft.kind)?'disabled':''}>${escape(row.draft.patch.title||'未命名事项')}</button><span class="small muted">${escape(module.moduleCatalog.modules[row.draft.kind])} / ${row.draft.baseRev?'原依据 '+row.draft.baseRev:'尚未建项'}${!module.enabledModules.includes(row.draft.kind)?' / 模块已停用':''}${row.local?' / 浏览器备份':''}</span><button data-action="draft-backup" data-slot="${escape(row.slot)}">下载备份</button></div>`).join('')+extra.html||'<p class="small muted">未发现本浏览器的未交草稿。</p>'}</div></details>`;
  }
  return {open,load,initialize,list,resume:async(module,slot)=>{const stored=(cache.get(module.id)??[]).find(row=>row.slot===slot);if(stored)await open(module,{id:stored.draft.id,kind:stored.draft.kind},stored);},backup:(module,slot)=>{const row=(cache.get(module.id)??[]).find(row=>row.slot===slot);if(row)download(module,row.draft);}};
}
