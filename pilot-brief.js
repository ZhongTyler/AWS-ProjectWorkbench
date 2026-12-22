import {$,$$,T,ico as i,esc as e,dateText,get,send} from './pilot-common.js';
const result=x=>({received:T.briefReceived,try:T.briefTry,hold:T.briefHold})[x?.status]||T.briefWaiting;
const titleOf=id=>({blade:'雾港信号',wind:'夜间邮局'})[id];
const date=t=>'<time>'+e(dateText(t))+'</time>';
const caption=x=>'<span class="briefState '+e(x.reply?.status||'')+'">'+e(result(x.reply))+'</span>'+date(x.reply?.at||x.at);
const stamp=c=>({choice:c.id,choiceRev:c.rev});

export function outbound({handle,dialog,close,report}){
 let token=0;
 async function refresh(){
  const id=++token;
  const slots=$$('[data-reach]'),summaries=$$('[data-status-for]');
  if(!slots.length&&!summaries.length)return;
  let info;
  try{info=await get('transfer');}
  catch{
   if(id===token){
    for(const slot of slots){delete slot.__view;slot.textContent=T.briefOffline;}
    for(const el of summaries){el.hidden=true;el.replaceChildren();}
   }
   return;
  }
  if(token!==id)return;
  for(const el of summaries.filter(x=>x.isConnected)){
   const items=info.items.filter(v=>v.choice===el.dataset.statusFor&&v.choiceRev===+el.dataset.rev&&v.active);
   const content=items.map(x=>'<b>'+e(titleOf(x.to))+' · '+e(result(x.reply))+'</b>').join('');
   if(el.__status!==content||el.hidden&&content)el.innerHTML=content;
   el.__status=content;el.hidden=!items.length;
  }
  for(const slot of slots.filter(s=>s.isConnected)){
   const c={id:slot.dataset.reach,rev:+slot.dataset.rev};
   const items=info.items.filter(v=>v.choice===c.id&&v.choiceRev===c.rev);
   const available=info.destinations.filter(t=>!items.some(x=>x.active&&x.project===t.project));
   const html=items.map(x=>'<div class="briefRow"><b>'+e(titleOf(x.to))+'</b>'+
     (x.active?caption(x)+'<button class="ref" data-withdraw="'+e(x.id)+'">'+e(T.briefRemove)+'</button>'+
      '<p>'+e(x.excerpt)+'</p>':'<span class="faint">'+e(T.briefRemoved)+'</span>'+date(x.at))+'</div>').join('')+
    (available.length?'<button class="shareMove" data-share="'+e(c.id)+'">'+i('link',16)+e(T.briefOne)+'</button>':
    !info.destinations.length?'<small>'+e(T.briefEmpty)+'</small>':'');
   if(slot.__view===JSON.stringify([items,available]))continue;
   slot.__view=JSON.stringify([items,available]);slot.innerHTML=html;
   for(const btn of $$('[data-withdraw]',slot))btn.onclick=()=>{
    const item=items.find(x=>x.id===btn.dataset.withdraw);
    dialog(T.briefRemove,'<p>'+e(titleOf(item.to))+'</p><blockquote>'+e(item.excerpt)+'</blockquote><p>'+e(T.briefRemoveHint)+'</p>'+
      '<div class="row"><button data-close>'+e(T.cancel)+'</button><button id="retract">'+e(T.briefRemove)+'</button></div>');
    $('#retract').onclick=handle(async()=>{
     await send('withdraw',{...stamp(c),project:item.project,to:item.to,expected:item.rev});
     close();report(T.briefRemoved);await refresh();
    });
   };
   const share=$('[data-share]',slot);
   if(share)share.onclick=()=>compose(c,available,items);
  }
 }
 function compose(c,targets,items){
  const key='brief:'+c.id+':'+c.rev;
  const initial=JSON.parse(sessionStorage.getItem(key)||'{}');
  let project=initial.project||'',excerpt=initial.excerpt||'';
  const edit=()=>{
   dialog(T.briefOne,'<form id="propose"><label>'+e(T.briefWhere)+'<select name="target" required><option value="">'+e(T.briefPick)+'</option>'+
    targets.map(x=>'<option value="'+e(x.project)+'" '+(x.project===project?'selected':'')+'>'+e(x.label)+'</option>').join('')+
    '</select></label><label>'+e(T.briefWrite)+'<textarea rows="5" name="excerpt" maxlength="800" required>'+e(excerpt)+'</textarea></label>'+
    '<p class="faint">'+e(T.briefRule)+'</p><div class="row"><button data-close type="button">'+e(T.briefSaveDraft)+'</button>'+
    '<button type="button" class="ref" id="clearExcerpt">'+e(T.briefClear)+'</button>'+
    '<button type="submit" class="primary">'+e(T.briefReview)+'</button></div></form>');
   const form=$('#propose');
   if(initial.excerpt){const label=document.createElement('small');label.textContent=T.briefResume;form.prepend(label);}
   $('#clearExcerpt').onclick=()=>{sessionStorage.removeItem(key);close();};
   form.oninput=()=>{
    project=form.elements.target.value;excerpt=form.elements.excerpt.value;
    sessionStorage.setItem(key,JSON.stringify({project,excerpt}));
   };
   form.onsubmit=ev=>{
    ev.preventDefault();form.oninput();
    const dest=targets.find(x=>x.project===project);
    if(!dest||!excerpt.trim()){form.elements.excerpt.focus();return;}
    const prev=items.find(x=>x.project===project);
    dialog(T.briefReview,'<h3>'+e(dest.label)+'</h3><blockquote>'+e(excerpt)+'</blockquote><p class="faint">'+e(T.briefRule)+'</p>'+
     '<div class="row"><button id="editBrief">'+e(T.briefBack)+'</button><button id="publish" class="primary">'+e(T.briefPublish)+'</button></div>');
    $('#editBrief').onclick=edit;
    $('#publish').onclick=handle(async()=>{
     await send('share',{...stamp(c),to:dest.role,project,expected:prev?.rev??0,confirmed:true,excerpt});
     sessionStorage.removeItem(key);close();report(T.briefSaved);await refresh();
    });
   };
  };
  edit();
 }
 return {refresh};
}

export function inbound({handle,frame,nav,report,permitted}){
 let serial=0,visibleKey='';
 const target=()=>$('#incomingList');
 function hide(){
  serial++;visibleKey='';const area=target();if(area){area.replaceChildren();area.ariaBusy='true';}
  if($('#briefBtn')){$('#briefBtn').hidden=true;$('#briefBtn').textContent='';}
 }
 async function refresh(){
  const ticket=++serial,button=$('#briefBtn');
  if(!button||document.hidden)return;
  const list=permitted()?target():null;
  let data;
  try{data=await get(list?'transfer':'transfer-count');}
  catch{data={available:false,items:[],count:0};}
  if(ticket!==serial||document.hidden)return;
  const n=list?data.items.length:data.count;
  button.hidden=!n;button.title=button.ariaLabel=T.briefs+' '+(n||0);
  button.innerHTML=i('link')+'<span>'+e(T.briefs)+'</span><b>'+(n||0)+'</b>';
  if(!list||!list.isConnected||!permitted())return;
  const signature=JSON.stringify(data);
  if(signature===visibleKey&&list.childElementCount)return;
  visibleKey=signature;
  list.ariaBusy='false';
  const opts={received:T.briefFocus,try:T.briefAccept,hold:T.briefReturn};
  list.innerHTML=data.items.map(x=>'<article data-brief="'+e(x.id)+'"><div class="row">'+caption(x)+'</div><p>'+e(x.excerpt)+'</p><div class="row">'+
   Object.entries(opts).filter(([k])=>k!==x.reply?.status&&!(k==='received'&&x.reply)).map(([k,s])=>'<button data-answer-brief="'+k+'">'+e(s)+'</button>').join('')+'</div></article>').join('')||
   '<div class="gate"><h2>'+e(data.available?T.briefMissing:T.briefGone)+'</h2>'+nav('overview',T.overview,'back','class="ref"')+'</div>';
  for(const b of $$('[data-answer-brief]',list))b.onclick=handle(async()=>{
   const x=data.items.find(x=>x.id===b.closest('[data-brief]').dataset.brief);
   try{
    await send('respond',{id:x.id,rev:x.rev,expected:x.reply?.rev??0,status:b.dataset.answerBrief});
    report(T.briefUpdated);
   }catch(err){if(err.status===409)throw Error(T.briefClash);throw err;}finally{await refresh();}
  });
 }
 const view=()=>frame(T.briefs,T.briefOrigin,'<button id="refreshBriefs">'+i('refresh')+e(T.briefReload)+'</button>')+
   '<p class="faint">'+e(T.briefLocal)+'</p><section id="incomingList" aria-live="polite" aria-busy="true"></section>';
 function bind(){
  if($('#refreshBriefs'))$('#refreshBriefs').onclick=refresh;
  refresh();
 }
 return {view,bind,refresh,hide};
}
