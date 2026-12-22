export function privateDraftView({request,notify,restore}){
  const box=document.getElementById('personalDrafts'),items=box.querySelector('ul'),summary=box.querySelector('summary'),status=document.getElementById('draftStatus');
  const writers=new Map(),rows=new Map();
  let context,path,ready,refreshing,listingVersion=0,lastRender;
  const backup=document.getElementById('exportDraft');
  const post=data=>request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  function render(){
    const state=JSON.stringify([context.config.modules,[...rows].map(([key,row])=>[key,row.rev])]);
    if(state===lastRender)return;lastRender=state;
    items.replaceChildren();box.hidden=false;
    summary.textContent=rows.size?'我的未交草稿（'+rows.size+'）':'我的未交草稿';
    for(const r of rows.values()){
      const li=document.createElement('li'),b=document.createElement('button'),d=r.draft;
      b.type='button';b.textContent=d.patch.title||'未命名'+(context.catalog.modules[d.kind]??'事项');
      b.onclick=()=>restore(d,r).catch(e=>notify(e.message));
      li.append(b,' · '+context.catalog.modules[d.kind]+' · '+(d.baseRev?'依据修订 '+d.baseRev:'尚未建项'));
      if(!context.config.modules.includes(d.kind)){b.disabled=true;li.append(' · 模块已收起');}
      const exportRow=document.createElement('button');exportRow.type='button';exportRow.textContent='下载备份';
      exportRow.setAttribute('aria-label','下载草稿备份 · '+b.textContent);
      exportRow.onclick=()=>download({id:d.id,kind:d.kind,rev:d.baseRev},d.patch);
      li.append(' ',exportRow);items.append(li);
    }
  }
  function list(){
    if(refreshing)return refreshing;
    const before=listingVersion;
    refreshing=request(path).then(result=>{
      if(before===listingVersion){rows.clear();for(const r of result)rows.set(r.slot,r);render();}
    }).finally(()=>{refreshing=null;});
    return refreshing;
  }
  function update(view){
    context=view;
    if(!path){path='/private-drafts/'+encodeURIComponent(view.config.projectId);ready=list();ready.catch(()=>{ready=null;});}
    else{render();list().catch(()=>{});}
  }
  async function initialized(){if(!ready)ready=list();try{await ready;}catch(e){ready=null;throw e;}}
  function writer(id,existing){
    if(existing||!writers.has(id))writers.set(id,{slot:existing?.slot??crypto.randomUUID(),rev:existing?.rev??0,pending:null,timer:null,tail:Promise.resolve()});
    return writers.get(id);
  }
  function drain(w){
    clearTimeout(w.timer);
    const next=w.pending;if(!next)return w.tail;
    w.pending=null;
    w.tail=w.tail.then(async()=>{
      try{
        await initialized();
        let result;
        try{result=await post({slot:w.slot,expected:w.rev,draft:next});}
        catch(e){if(e.status!==409)throw e;w.slot=crypto.randomUUID();w.rev=0;result=await post({slot:w.slot,expected:0,draft:next});}
        w.rev=result.rev;listingVersion++;rows.set(w.slot,{...result,draft:next});render();status.textContent='草稿已保存在本机';
      }catch(e){w.pending??=next;backup.hidden=false;status.textContent='编辑暂存在此浏览器页，连接后重试';}
    });return w.tail;
  }
  function change(base,patch){
    const w=writer(base.id);w.pending={id:base.id,kind:base.kind,baseRev:base.rev,patch};clearTimeout(w.timer);
    status.textContent='正在暂存草稿';w.timer=setTimeout(()=>drain(w),180);
  }
  async function finish(id){
    const w=writers.get(id);if(!w)return;clearTimeout(w.timer);w.pending=null;await w.tail;w.pending=null;
    writers.delete(id);
    if(!w.rev)return;
    try{await post({slot:w.slot,expected:w.rev,draft:null});listingVersion++;rows.delete(w.slot);render();status.textContent='';}
    catch(e){status.textContent=e.status===409?'另一页的草稿已保留':'已正式保存，旧草稿仍可核对';}
  }
  function retry(){for(const w of writers.values())if(w.pending)drain(w);}
  window.addEventListener('online',retry);window.addEventListener('pagehide',retry);
  const importer=document.getElementById('importDraft');
  importer.onchange=async()=>{
    try{
      const file=importer.files[0];if(!file)return;if(file.size>500000)throw Error('草稿备份超过大小限制');
      const data=JSON.parse(await file.text()),d=data.draft;
      if(data.format!=='workbench-private-draft-1'||data.project!==context.config.projectId)throw Error('草稿属于其他项目或格式无效');
      if(!d||typeof d.id!=='string'||d.id.length>180||!d.id||!context.config.modules.includes(d.kind)||!Number.isSafeInteger(d.baseRev)||d.baseRev<0||
        !d.patch||Object.keys(d.patch).length!==4||!['title','owner','state','note'].every(k=>typeof d.patch[k]==='string'&&d.patch[k].length<=30000))throw Error('草稿字段无效或对应模块已收起');
      await restore(d,null);
    }catch(e){notify(e.message);}finally{importer.value='';}
  };
  function download(base,patch){
    if(!base)return;
    const data={format:'workbench-private-draft-1',project:context.config.projectId,draft:{id:base.id,kind:base.kind,baseRev:base.rev,patch}};
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download='工作台草稿.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  return {update,change,finish,resume:(id,row)=>writer(id,row),retry,download};
}
