const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const act=(name,fn)=>{const b=node('button',name);b.type='button';b.onclick=fn;return b;};
export function researchDesk(host,request,onRefresh,notify,options={}){
  const restored=options.drafts?.requested()?.draft;
  let view,version=restored?.baseRev,renderSeq=0,draftId=restored?.id;
  const comments=new Map(),requests=new Map();
  const canWrite=options.canWrite!==false;
  const post=input=>request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  const at=r=>request('/api/record?'+new URLSearchParams({id:r.id,rev:r.rev}));
  async function draw(){
    const seq=++renderSeq;
    const draft=view.records.find(r=>r.id===draftId);
    if(!draft||!view.config.modules.includes('drafts')){host.hidden=true;return;}
    try{
      const item=await at({id:draftId,rev:version});
      const evidence=await Promise.all(item.refs.map(at));
      if(seq!==renderSeq)return;
      host.replaceChildren();host.hidden=false;
      const grid=node('div');grid.className='evidence-grid';
      const text=node('article'),refs=node('aside');grid.append(text,refs);host.append(grid);
      const drafts=view.records.filter(r=>r.kind==='drafts');
      if(drafts.length>1){
        const picker=node('select');picker.setAttribute('aria-label','选择研究稿件');
        for(const d of drafts)picker.add(new Option(d.title,d.id));
        picker.value=draftId;picker.onchange=()=>{draftId=picker.value;version=drafts.find(r=>r.id===draftId).rev;draw();};text.append(picker);
      }
      const versionMenu=node('select');versionMenu.setAttribute('aria-label','查看稿件修订');
      for(let i=draft.rev;i>=1;i--)versionMenu.add(new Option('修订 '+i,i));
      versionMenu.value=item.rev;versionMenu.onchange=()=>{version=Number(versionMenu.value);draw();};
      const copy=node('blockquote',options.renderMarkdown?'':item.note);
      if(options.renderMarkdown){copy.className='research-copy';copy.innerHTML=options.renderMarkdown(item.note);const first=copy.firstElementChild;if(first?.matches('h1')&&first.textContent===item.title)first.remove();}
      text.append(node('h3',item.title),versionMenu,copy);
      if(item.rev!==draft.rev){const update=act('查看最新修订 '+draft.rev,()=>{version=draft.rev;draw();});text.append(node('p','当前查看修订 '+item.rev+'，已有新版修订 '+draft.rev+'。'),update);}
      if(options.recordHref){const link=node('a','打开本稿固定原文');link.className='research-origin-link';link.href=options.recordHref(item);text.append(link);}
      if(item.sourceLocator){const locator=node('small','稿件原文 · '+item.sourceLocator.path);locator.className='research-locator';text.append(locator);}
      const question=evidence.find(s=>s.kind==='questions');
      if(question)text.append(node('p','研究问题 · '+question.title));
      if(item.rev>1){
        const earlier=await at({id:item.id,rev:item.rev-1});if(seq!==renderSeq)return;
        if(options.recordHref){const detail=node('details');detail.className='research-previous';detail.append(node('summary','上一修订正文'),node('p',earlier.note));text.append(detail);}else text.append(node('p','上稿 · '+earlier.note));
      }
      refs.append(node('h3','本稿引用'));
      for(const entry of evidence.filter(s=>s.kind==='sources')){
        const locator=entry.sourceLocator;
        const location=locator?locator.path+(locator.paragraph?' · 第 '+locator.paragraph+' 段':' · 全文'):'第 1 段';
        const raw=node('details'),sum=node('summary',entry.title+' · 修订 '+entry.rev+' · '+location);
        raw.append(sum,node('p',entry.note));if(options.recordHref){const link=node('a','打开此份来源原件');link.href=options.recordHref(entry);raw.append(link);}refs.append(raw);
      }
      const reviewId='review:'+item.id+':'+item.rev;
      const review=view.records.find(r=>r.id===reviewId);
      if(!view.config.modules.includes('reviews'))return;
      if(review){text.append(node('p','本稿批注 · '+review.note));}
      else if(canWrite){
        const stored=options.drafts?.read(item.id,item.rev)?.draft;
        if(stored&&!comments.has(reviewId)){comments.set(reviewId,stored.data.note);requests.set(reviewId,{note:stored.data.note.trim(),requestId:stored.data.requestId});}
        const label=node('label','本稿批注'),input=node('textarea'),status=node('p',stored?'已恢复本机草稿 · 所评稿件修订 '+item.rev:'');status.className='small muted';status.setAttribute('role','status');input.value=comments.get(reviewId)??'';
        const remember=()=>{
          comments.set(reviewId,input.value);let pending=requests.get(reviewId);
          if(pending?.note!==input.value.trim()){pending={note:input.value.trim(),requestId:crypto.randomUUID()};requests.set(reviewId,pending);}
          options.drafts?.save({id:item.id,kind:'reviews',baseRev:item.rev,title:'批注 · '+item.title,data:{note:input.value,requestId:pending.requestId}},text=>{if(status.isConnected)status.textContent=text;});
        };input.oninput=remember;label.append(input);
        const submit=act('提交本稿批注',async()=>{
          if(!input.value.trim()){input.focus();return;}
          submit.disabled=true;input.disabled=true;remember();await options.drafts?.flush(item.id,item.rev);let pending=requests.get(reviewId);
          if(pending?.note!==input.value.trim()){pending={note:input.value.trim(),requestId:crypto.randomUUID()};requests.set(reviewId,pending);}
          try{
            await post({id:reviewId,kind:'reviews',expected:0,requestId:pending.requestId,patch:{title:'复核 '+item.title,note:pending.note,refs:[{id:item.id,rev:item.rev}]}});
            await options.drafts?.finish(item.id,item.rev,pending.requestId);
            comments.delete(reviewId);requests.delete(reviewId);await onRefresh();await draw();notify('批注已保存，所评稿件为修订 '+item.rev+'。');
          }catch(e){notify(e.message);}finally{submit.disabled=false;input.disabled=false;}
        });text.append(label,status,submit);
      }
      if(item.rev>1){
        const id='accept:'+item.id+':'+item.rev;
        if(view.records.some(r=>r.id===id))text.append(node('p','此修订已确认'));
        else if(canWrite)text.append(act('确认此稿与引用',async()=>{
          try{
            await post({id,kind:'reviews',expected:0,requestId:id,patch:{title:'确认稿件修订 '+item.rev,note:'已核对本稿引用。',refs:[{id:item.id,rev:item.rev}]}});
            await onRefresh();await draw();notify('已确认此修订。');
          }catch(e){notify(e.message);}
        }));
      }
    }catch(e){if(seq===renderSeq)notify(e.message);}
  }
  let stamp='';
  const show=function(context,kind){
    view=context;
    const drafts=context.records.filter(r=>r.kind==='drafts');
    const next=context.config.preset==='research'&&kind==='drafts'?(drafts.find(r=>r.id===draftId)??drafts[0]):undefined;
    if(!next){draftId=undefined;stamp='';renderSeq++;host.hidden=true;return;}
    const key=JSON.stringify(context.records.filter(r=>r.kind==='drafts'||r.kind==='reviews').map(r=>[r.id,r.rev]));
    if(key===stamp)return;
    if(draftId!==next.id){version=next.rev;draftId=next.id;}
    stamp=key;draw();
  };show.destroy=()=>{renderSeq++;};return show;
}
