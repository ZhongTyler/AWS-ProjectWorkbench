const format='workbench-private-form-1';
const labels={'native-atlas-review':'原资源意见','task-next':'下一行动','task-control':'任务暂停/恢复','feedback-verdict':'处理结果复验','artifact-upload':'原件登记','harbor-capture':'试玩批注','task-feedback':'任务反馈','research-comment':'批注','team-time':'工时','level-rule':'关卡参数','brainstorm-resume':'讨论续接','brainstorm-idea':'候选','brainstorm-conclusion':'讨论结论','asset-choice':'资源比较','project-opinion':'项目意见'};
export function privateForms({api,initialize,changed,escape,notice}){
  const cache=new Map(),loading=new Map(),epochs=new Map(),writers=new Map(),modules=new Map(),nativeReady=new Map();
  const endpoint=module=>'/private-drafts/'+encodeURIComponent(module.nativeDrafts?.projectId??module.id)+'?'+new URLSearchParams({module:module.id,format});
  const canStore=(module,draft)=>module.nativeDrafts?draft.type==='native-atlas-review'&&draft.data?.module===module.id:module.writable&&module.writableKinds?.includes(draft.kind);
  function prepare(module){if(!module.nativeDrafts)return initialize(module);if(!nativeReady.has(module.id))nativeReady.set(module.id,api(endpoint(module)).catch(error=>{nativeReady.delete(module.id);throw error;}));return nativeReady.get(module.id);}
  const fileUrl=(module,key)=>'/private-drafts/'+encodeURIComponent(module.id)+'/files/'+encodeURIComponent(key)+'?'+new URLSearchParams({module:module.id});
  const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
  async function stageFile(module,file,key=crypto.randomUUID()){
    if(!file.size||file.size>16*1024*1024)throw Error('单份原件需1字节至16 MiB');
    await initialize(module);const bytes=await file.arrayBuffer(),expected=await hash(bytes),response=await fetch(fileUrl(module,key),{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Workbench-Name':encodeURIComponent(file.name)},body:bytes}),result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});if(result.hash!==expected||result.size!==file.size||result.name!==file.name)throw Error('暂存回执与所选文件不符，请保留原文件。');return result;
  }
  async function fileBlob(module,file){const response=await fetch(fileUrl(module,file.key));if(!response.ok)throw Error((await response.json()).error);const bytes=await response.arrayBuffer();if(bytes.byteLength!==file.size||await hash(bytes)!==file.hash)throw Error('暂存字节与草稿依据不符');return new Blob([bytes]);}
  const base64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
  const localKey=(module,slot)=>'wb-private-form:'+module.id+':'+slot;
  const identity=(module,draft)=>[module.id,draft.type,draft.id,draft.baseRev].join('/');
  const rows=module=>cache.get(module.id)??[];
  const notify=module=>changed?.(module.id);
  function put(module,row){epochs.set(module.id,(epochs.get(module.id)??0)+1);cache.set(module.id,[row,...rows(module).filter(item=>item.slot!==row.slot)]);notify(module);}
  function remove(module,slot){epochs.set(module.id,(epochs.get(module.id)??0)+1);cache.set(module.id,rows(module).filter(row=>row.slot!==slot));notify(module);try{localStorage.removeItem(localKey(module,slot));}catch{}}
  function backupLocal(module,row){try{localStorage.setItem(localKey(module,row.slot),JSON.stringify(row));}catch{}}
  async function loadActual(module){
    if((!module.writable||module.adapter)&&!module.nativeDrafts)return [];
    await prepare(module);const epoch=epochs.get(module.id)??0;
    const result=await api(endpoint(module)),all=new Map(result.map(row=>[row.slot,row]));
    try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith('wb-private-form:'+module.id+':'))continue;const row=JSON.parse(localStorage.getItem(key));if(Object.hasOwn(labels,row?.draft?.type))all.set(row.slot,{...row,local:true});}}catch{}
    if(epoch===(epochs.get(module.id)??0)){cache.set(module.id,[...all.values()]);notify(module);}
    return rows(module);
  }
  function load(module){if(!loading.has(module.id))loading.set(module.id,loadActual(module).finally(()=>loading.delete(module.id)));return loading.get(module.id);}
  function context(module,type,area){
    const matching=()=>rows(module).filter(row=>row.draft.type===type&&row.draft.area===area);
    const read=(id,rev)=>matching().find(row=>row.draft.id===id&&row.draft.baseRev===rev);
    async function flush(w){
      clearTimeout(w.timer);w.tail=w.tail.then(async()=>{
        await prepare(module);
        while(w.pending&&!w.done){const draft=w.pending;w.pending=null;
          try{
            let result;
            try{result=await api(endpoint(module),{format,slot:w.slot,expected:w.rev,draft});}
            catch(error){if(error.status!==409)throw error;try{localStorage.removeItem(localKey(module,w.slot));}catch{}w.slot=crypto.randomUUID();w.rev=0;await load(module);backupLocal(module,{slot:w.slot,rev:0,draft});result=await api(endpoint(module),{format,slot:w.slot,expected:0,draft});}
            w.rev=result.rev;put(module,{...result,draft});
            if(w.pending)backupLocal(module,{slot:w.slot,rev:w.rev,draft:w.pending});else try{localStorage.removeItem(localKey(module,w.slot));}catch{}
            w.status?.(w.pending?'正在暂存更新…':'草稿已保存在本机');
          }catch(error){w.pending??=draft;w.status?.('草稿尚未写入本机：'+error.message+'。可从草稿清单下载备份。');break;}
        }
      }).catch(error=>w.status?.('草稿暂存失败：'+error.message));return w.tail.then(()=>!w.pending);
    }
    function save(info,status){
      if(!canStore(module,{...info,type}))return;
      const draft={...info,type,area},key=identity(module,draft);let w=writers.get(key);
      if(!w){const stored=read(info.id,info.baseRev);w={module,slot:stored?.slot??crypto.randomUUID(),rev:stored?.rev??0,tail:Promise.resolve()};writers.set(key,w);}
      w.status=status;w.pending=draft;w.done=false;backupLocal(module,{slot:w.slot,rev:w.rev,draft});put(module,{slot:w.slot,rev:w.rev,draft,local:true});clearTimeout(w.timer);status?.('正在暂存草稿…');w.timer=setTimeout(()=>flush(w),180);
    }
    async function finish(id,rev,requestId){
      const key=identity(module,{type,id,baseRev:rev}),stored=read(id,rev),w=writers.get(key);
      if(requestId!==undefined&&(w?.pending??stored?.draft)?.data?.requestId!==requestId)return false;
      if(w){clearTimeout(w.timer);w.pending=null;w.done=true;await w.tail;}
      const slot=w?.slot??stored?.slot,expected=w?.rev??stored?.rev;if(!slot)return;
      try{await api(endpoint(module),{format,slot,expected:expected??0,draft:null});remove(module,slot);writers.delete(key);}
      catch(error){w?.status?.('内容已提交，原草稿仍保留供核对。');}
    }
    const requested=()=>matching().find(row=>row.slot===new URLSearchParams(location.search).get('formDraft'));
    return {load:()=>load(module),read,find:predicate=>matching().find(predicate),latest:id=>requested()?.draft.id===id?requested():matching().find(row=>row.draft.id===id),current:()=>requested()??matching()[0],save,finish,requested,flush:(id,rev)=>{const w=writers.get(identity(module,{type,id,baseRev:rev}));return w?flush(w):Promise.resolve(true);},changeBasis:async(oldRev,info,status)=>{const oldRequest=read(info.id,oldRev)?.draft.data.requestId;save(info,status);const w=writers.get(identity(module,{type,id:info.id,baseRev:info.baseRev}));if(w&&await flush(w)&&oldRev!==info.baseRev&&oldRequest!==undefined)await finish(info.id,oldRev,oldRequest);}};
  }
  function list(module){
    modules.set(module.id,module);const items=rows(module);return {count:items.length,html:items.map(row=>{
      const d=row.draft,allowed=module.nativeDrafts?canStore(module,d):module.enabledModules.includes(d.area)&&module.writableKinds?.includes(d.kind);
      const label=escape(d.title||'未交内容'),href='/workspace?'+new URLSearchParams({page:d.type==='task-control'?'task':['task-feedback','feedback-verdict','native-atlas-review'].includes(d.type)?'review':'module-area',module:module.id,...['task-feedback','task-control'].includes(d.type)?{task:d.id}:d.type==='feedback-verdict'?{task:d.data.task.id}:d.type==='native-atlas-review'?{task:d.data.taskId}:{area:d.area},formDraft:row.slot});
      return `<div class="draft-row">${allowed?`<a href="${escape(href)}">${label}</a>`:`<span>${label}</span>`}<span class="small muted">${escape(labels[d.type]??'专业草稿')} / ${d.type==='native-atlas-review'?'原候选 '+escape(d.data.versionId):'原依据 '+d.baseRev}${allowed?'':' / 模块已停用'}${row.local?' / 浏览器备份':''}</span><button data-action="form-draft-backup" data-slot="${escape(row.slot)}">下载备份</button></div>`;
    }).join('')+`<label class="field small">从备份恢复专业草稿<input type="file" accept="application/json,.json" data-form-import="${escape(module.id)}"></label>`};
  }
  async function backup(module,slot){const row=rows(module).find(item=>item.slot===slot);if(!row)return;try{const data={format,project:module.id,draft:row.draft};if(row.draft.type==='artifact-upload'&&row.draft.data.file){const file=row.draft.data.file;data.filePayload={key:file.key,name:file.name,content:await base64(await fileBlob(module,file))};}const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='工作台专业草稿.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(error){notice?.('草稿备份未完成：'+error.message);}}
  window.addEventListener('online',()=>{for(const w of writers.values())if(w.pending)context(w.module,w.pending.type,w.pending.area).flush(w.pending.id,w.pending.baseRev);});
  document.addEventListener('change',async event=>{
    const input=event.target;if(!input.matches('[data-form-import]'))return;
    const module=modules.get(input.dataset.formImport),file=input.files[0];input.value='';if(!file||!module||!module.writable&&!module.nativeDrafts)return;
    try{
      if(file.size>22500000)throw Error('草稿备份超过大小限制');
      const data=JSON.parse(await file.text());if(data.format!==format||data.project!==module.id)throw Error('草稿属于其他项目或格式不支持');
      if(data.draft?.type!=='artifact-upload'&&file.size>200000)throw Error('草稿备份超过大小限制');
      if(data.filePayload){const payload=data.filePayload,meta=data.draft?.data?.file;if(data.draft?.type!=='artifact-upload'||!meta||payload.key!==meta.key||payload.name!==meta.name||typeof payload.content!=='string'||payload.content.length>Math.ceil(16*1024*1024/3)*4)throw Error('备份中的文件依据无效');const binary=atob(payload.content),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);if(bytes.length!==meta.size||await hash(bytes)!==meta.hash)throw Error('备份文件字节与摘要不符');data.draft.data.file=await stageFile(module,new File([bytes],payload.name),payload.key);}
      if(module.nativeDrafts&&!canStore(module,data.draft))throw Error('草稿不属于当前原资源来源');
      await prepare(module);const result=await api(endpoint(module),{format,slot:crypto.randomUUID(),expected:0,draft:data.draft});put(module,{...result,draft:data.draft});notice?.('专业草稿已恢复，请从清单打开原内容核对。');
    }catch(error){notice?.('无法恢复草稿：'+error.message);}
  });
  return {context,load,list,backup,stageFile,fileBlob,fileUrl,base64};
}
