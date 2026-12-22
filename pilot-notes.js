import {$,$$,esc as e,ico as i,dateText,send} from './pilot-common.js';
import {clip,ref,isText} from './pilot-topics.js';
import {art} from './pilot-art.js';
import {L} from './pilot-language.js';
const mainKey='ideas:capture';
export function notes(ctx){
 const {assist,handle,dialog,close,report,go,remote,redraw,starButton,bindStars,read,store,setState,replace,pick,list,selected}=ctx;
 let scope,query,group,max,focus,rows=[],open=new Set();
 const rationale=x=>x?'<details class="bsVersions bsResearch"><summary>GPT 建议 · 为什么值得试</summary><h4>借用的部分</h4><p>'+e(x.kept)+'</p><h4>哪里可能行不通</h4><p>'+e(x.risk)+'</p><h4>试一轮</h4><p>'+e(x.trial)+'</p></details>':'';
 const stamp=t=>'<time>'+e(dateText(t))+'</time>';
 const topics=()=>[...(ctx.data?.groups?.keys()||[])].filter(Boolean);
 const title=x=>x.info?.title||clip(x.label,50);
 const titleButton=x=>'<button data-focus="'+e(x.id)+'" class="ref">'+e(title(x))+i('chev',15)+'</button>';
 const runs=()=>ctx.data?.results||[...(ctx.source().runs||[])].reverse();
 const origin=id=>runs().find(x=>x.id===id);
 const changedSource=s=>{const x=origin(s.id);return x?.stale||!!x?.rev&&x.rev!==s.hash;};
 const find=txt=>ctx.data?.index(txt,'',4)||[];
 function composer(base,inline){
  const attach=base.session&&base.origin==='extract';
  return '<form id="'+(inline?'fast':'bsCapture')+'" class="bsCompose">'+
   (attach?'<div class="bsCaption">'+i('book',16)+e(origin(base.session)?.title||'原讨论')+'</div>':'')+
   '<textarea id="'+(inline?'fastText':'extraText')+'" aria-label="灵感原文" name="text" aria-keyshortcuts="Control+Enter Meta+Enter" required maxlength="4000" rows="'+(inline?2:5)+'" placeholder="'+L.captureHint+'">'+e(base.text||'')+'</textarea>'+rationale(base.rationale)+
   '<div class="bsExpanded" hidden><label>'+e(L.tag)+'<input name="question" list="bsTopicNames" autocomplete="off" maxlength="160" placeholder="例如，怎样让换武器更有用" value="'+e(base.question||'')+'"></label>'+
   (attach||base.parent||base.origins?'':'<label>'+L.source+'<select name="session"><option value="">独立灵感</option>'+runs().map(x=>'<option value="'+e(x.id)+'" '+(base.session===x.id?'selected':'')+'>'+e(x.title)+'</option>').join('')+'</select></label>')+
   '</div><datalist id="bsTopicNames">'+topics().map(x=>'<option value="'+e(x)+'"></option>').join('')+'</datalist>'+
   '<div class="bsMatches" aria-live="polite" hidden></div><div class="bsSaveRow"><button class="bsPlain" type="button" data-extra aria-expanded="false">'+i('plus',16)+
    (attach||base.parent||base.origins?'主题':L.more)+'</button><button class="primary" type="submit">'+e(base.origin==='branch'?'存为新方向':base.parent?'保存修订':L.save)+'</button></div></form>';
 }
 function bindComposer(f,base,key){
  const input=f.elements.text,groupField=f.elements.question,extra=$('[data-extra]',f),panel=$('.bsExpanded',f),matches=$('.bsMatches',f);
  let expected=base.sessionHash?Promise.resolve(base.sessionHash):null;
  const lookup=()=>{
   const id=f.elements.session?.value??base.session;
   expected=id?remote(id).then(r=>r.rev,()=>null):null;
   if(f.elements.session&&expected)expected.then(rev=>{
    if(rev&&f.isConnected&&f.elements.session.value===id&&read(key,null)?.session===id)store(key,{...fields(),sessionHash:rev});
   });
  };
  const fields=()=>{
   const obj={...base,...Object.fromEntries(new FormData(f))};
   if(f.elements.session)obj.sessionHash=obj.session&&read(key,null)?.session===obj.session?read(key,null).sessionHash:undefined;
   return obj;
  };
  if(!expected&&base.session)lookup();
  if(f.elements.session)f.elements.session.onchange=lookup;
  const more=show=>{panel.hidden=!show;extra.setAttribute('aria-expanded',show);extra.innerHTML=i(show?'close':'plus',15)+e(show?'收起':base.origin==='extract'||base.parent||base.origins?'主题':L.more);};
  extra.onclick=()=>{const hidden=panel.hidden;more(hidden);if(hidden)groupField.focus();};
  if((base.question||base.session)&&base.origin!=='extract')more(true);
  function near(){
   const term=input.value.trim();const v=term.length>1?find(term).filter(y=>y.row.id!==base.parent).slice(0,2):[];
   matches.hidden=!v.length;
   matches.innerHTML=v.length?'<small>可能相关</small>'+v.map(({row})=>'<button type="button" class="ref" data-near="'+e(row.id)+'">'+e(clip(row.result?.title||row.item?.label,24))+'</button>').join(''):'';
   const suggestion=v.find(y=>y.row.item?.topic)?.row?.item;
   if(suggestion&&!groupField.value&&suggestion.topic){
    const b=document.createElement('button');b.type='button';b.dataset.adopt='';b.className='ref';
    b.innerHTML=i('plus',14)+'归到「'+e(clip(suggestion.topic,21))+'」';
    b.onclick=()=>{groupField.value=suggestion.topic;more(true);store(key,fields());b.remove();};matches.prepend(b);
   }
   for(const b of $$('[data-near]',matches))b.onclick=()=>{store(key,fields());close();const id=b.dataset.near;return id.startsWith('bs-')?go('library',{discussion:id}):go('ideas',{focus:id});};
  }
  let timer;
  f.oninput=()=>{store(key,fields());clearTimeout(timer);timer=setTimeout(near,170);};
  f.onkeydown=ev=>{if(!ev.isComposing&&ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();f.requestSubmit();}};
  const save=handle(async()=>{
   const values=fields();
   if(!values.text.trim())return ctx.error('先写一句想法。');
   const btn=$('[type=submit]',f);btn.disabled=true;
   try{
    const sha=expected?await expected:null;
    if(values.session&&!sha)throw Error('这篇讨论暂时无法读取，请重试。灵感仍在。');
    if(input.value!==values.text||groupField.value!==values.question||f.elements.session&&f.elements.session.value!==values.session)return;
    input.readOnly=true;groupField.readOnly=true;
    let r;
    try{r=await send('idea',{...values,sessionHash:sha||undefined});}
    catch(err){
     const conflict=values.origin==='revision'&&/已有修订/.test(err.message);
     if((conflict||values.session&&/原讨论已更新/.test(err.message))&&!$('[data-rescue]',f)){
      const rescue=document.createElement('button');rescue.type='button';rescue.dataset.rescue='';rescue.className='ref';
      rescue.textContent=conflict?'把当前文字另存为新方向':'保留文字，去掉旧出处';
      rescue.onclick=()=>{
       const value=fields();store(key);close();
       quick(conflict?{...value,origin:'branch',text:input.value,rescue:true}:{text:input.value,question:groupField.value,rescue:true});
      };
      $('.bsSaveRow',f).after(rescue);
     }
     throw err;
    }
    store(key);clearTimeout(timer);close();
    const next={focus:r.id};
    if(ctx.tab==='ideas'||ctx.tab==='topics'){
     setState({notebookNotes:{scope:'recent',focus:r.id}});
     await redraw();$('[data-idea="'+r.id+'"]')?.scrollIntoView({block:'nearest'});
    }else await go('ideas',next);
    report(L.saved);
   }finally{btn.disabled=false;input.readOnly=false;groupField.readOnly=false;}
  });
  f.onsubmit=ev=>{ev.preventDefault();if(!$('[type=submit]',f).disabled)save();};
 }
 function quick(values={},passage=''){
  const path=values.parent?values.origin+':'+values.parent:values.session?'extract:'+values.session:values.origins?'new:'+values.origins.map(x=>x.id).join(':')+':'+(values.direction??''):'';
  const key=values.rescue?'ideas:rescue:'+path:path?'ideas:edit:'+path+(passage?':'+passage:''):mainKey;
  const saved=read(key,null),base=saved||values;
  const heading=base.origin==='branch'?L.fork:base.parent?L.revise:base.origin==='extension'?L.newDirection:base.origin==='extract'?L.excerpt:L.record;
  dialog(heading,(base.origin==='extract'?'<p class="bsHint">'+e(L.extractHint)+'</p>':'')+composer(base,false),'bsPop');
  bindComposer($('#bsCapture'),base,key);$('#bsCapture textarea').focus();
 }
 const ownTopic=x=>x.topic||L.unfiled;
 function sortInto(items){
  const question=items.every(x=>x.topic===items[0].topic)?items[0].topic:'';
  dialog(L.setGroup,'<form id="bsMove"><label>将 '+items.length+' 条灵感归到<input list="bsMoveNames" name="question" maxlength="160" value="'+e(question)+'" placeholder="留空则移回待整理"></label>'+
    '<datalist id="bsMoveNames">'+topics().map(x=>'<option value="'+e(x)+'"></option>').join('')+'</datalist>'+
    '<div class="bsEnd"><button class="primary">确认归类</button></div></form>','bsPop');
  const f=$('#bsMove');f.elements.question.focus();
  const move=handle(async()=>{
   const to=f.elements.question.value.trim();
   await send('topic',{question:to,refs:items.map(x=>({...ref(x),expected:x.moveRev}))});
   close();replace([]);setState({notebookNotes:{scope:'topic',group:to}});await redraw();report('已归到「'+(to||L.unfiled)+'」');
  });
  f.onsubmit=ev=>{ev.preventDefault();move();};
 }
 function organize(x){
  dialog(L.organize,'<div id="bsTidy"><p class="bsHint">只把这一条灵感发给 OpenAI。确认后才会保存标题、主题和关键词，保留原话。</p><blockquote>'+e(x.data.text)+'</blockquote><div class="bsEnd"><button class="primary" id="bsSort">'+i('spark')+'生成整理建议</button></div><div aria-live="polite" id="bsSuggested"></div></div>','bsPop');
  const btn=$('#bsSort');
  btn.onclick=handle(()=>assist.ask(btn,{task:'organize',lines:[x.data.text]},(v,money)=>{
   btn.hidden=true;
   $('#bsSuggested').innerHTML='<form id="bsEdit"><label>'+L.newName+'<input name="title" required maxlength="64" value="'+e(v.title)+'"></label>'+
    '<label>'+L.tag+'<input name="topic" maxlength="160" list="bsTopicNames" value="'+e(x.topic||v.topic)+'"></label>'+
    '<label>'+L.keywords+'<input name="keywords" value="'+e(v.tags.join('，'))+'"></label>'+
    '<label>'+L.follow+'<textarea name="question" rows="2" maxlength="450">'+e(v.question)+'</textarea></label>'+money+'<div class="bsEnd"><button class="primary">'+L.keep+'</button></div></form>';
   const f=$('#bsEdit');
   const apply=handle(async()=>{
    const d=Object.fromEntries(new FormData(f));
    const tags=d.keywords.split(/[,，、]/).map(y=>y.trim()).filter(Boolean);
    if(tags.length>5||tags.some(t=>t.length>24))throw Error('最多五个关键词，每个不超过 24 字。');
    await send('topic',{refs:[{...ref(x),expected:x.moveRev}],question:d.topic,info:{title:d.title,tags,question:d.question}});
    close();setState({notebookNotes:{scope:'recent',focus:x.id}});await redraw();report('已保存整理结果，原文未改。');
   });
   f.onsubmit=ev=>{ev.preventDefault();apply();};f.elements.title.focus();
  }));
 }
 function related(x){
  const hits=ctx.data.index(x.data.text,x.id,24);
  const direct=hits.map(y=>y.row.id);
  const targets=[...ctx.data.latestOnly.filter(t=>t.root!==x.root).map(y=>({id:y.id,label:title(y),text:y.data.text,excerpt:y.topic||clip(y.data.text,65)})),
   ...ctx.data.results.filter(r=>r.rev).map(r=>({id:r.id,label:r.title,text:[r.line,r.agreed,r.question].join(' '),excerpt:r.line}))];
  targets.sort((a,b)=>(direct.includes(a.id)?direct.indexOf(a.id):99)-(direct.includes(b.id)?direct.indexOf(b.id):99));
  if(!targets.length)return ctx.error('还没有其他灵感或导读。');
  assist.rank(x.data.text,targets,r=>r.id.startsWith('bs-')?go('library',{discussion:r.id}):go('ideas',{focus:r.id}),true);
 }
 function versions(x){
  const family=ctx.data.families.get(x.root)||[];
  const original=x.data.source;
  const lineage=(x.data.origins||[]).map(y=>ctx.assigned(y.id)).filter(Boolean);
  if(x.via&&ctx.assigned(x.via))lineage.push(ctx.assigned(x.via));
  const old=family.slice(1);
  const trail=ctx.data.choices.filter(y=>y.refs.some(r=>family.some(k=>k.id===r.id))||y.data.combined?.id===x.id);
  const sameTopic=original&&ownTopic(x)===(origin(original.id)?.title||original.title);
  return (original&&!sameTopic?'<div class="bsLinkLine">'+i('book',15)+'<button class="ref" data-origin="'+e(original.id)+'">'+e(origin(original.id)?.title||clip(original.title,44))+'</button>'+
   (changedSource(original)?'<small>讨论已有变化，此处保留摘录时的文字。</small>':'')+'</div>':'')+
   (lineage.length?'<div class="bsLinkLine">来自 '+lineage.map(titleButton).join('')+'</div>':'')+
   (old.length?'<details class="bsVersions"><summary>修订记录 · '+family.length+' 版</summary>'+
    old.map((r,n)=>'<section><h4>'+(n===old.length-1?'原话':'第 '+(old.length-n)+' 版')+' '+stamp(r.data.created)+'</h4><p>'+e(r.data.text)+'</p>'+rationale(r.data.rationale)+'<button class="ref" data-fork="'+e(r.id)+'">'+L.fork+'</button></section>').join('')+'</details>':'')+
   (trail.length?'<details class="bsVersions"><summary>相关取舍 · '+trail.length+'</summary>'+trail.map(v=>'<section><p>'+e(v.data.why)+'</p><button class="ref" data-answer="'+e(v.id)+'">查看取舍与项目答复'+i('chev',16)+'</button></section>').join('')+'</details>':'');
 }

 function card(x){
  const count=ctx.data.families.get(x.root).length;
  const hasVersion=count>1,expanded=open.has(x.id);
  const txt=x.data.text,heading=x.info?.title;
  const oldMatch=query&&!isText(x.search,query);
  const selectedNow=selected.has(x.id),src=x.data.source;
  const sourceTag=src&&ownTopic(x)===(origin(src.id)?.title||src.title);
  const oldTopic=x.data.question!==x.topic?'<small class="originalGroup">原主题 · '+e(x.data.question||L.unfiled)+'</small>':'';
  return '<article class="bsNote'+(focus===x.id?' spotlight':'')+(selectedNow?' checked':'')+'" data-idea="'+e(x.id)+'">'+
   '<div class="bsNoteHead"><label class="bsPick"><input type="checkbox" data-pick="'+e(x.id)+'" aria-label="选中 '+e(clip(title(x),32))+'" '+(selectedNow?'checked':'')+'></label>'+
   (sourceTag?'<button class="bsTopicTag ref" data-origin="'+e(src.id)+'">'+i('book',15)+e(clip(ownTopic(x),38))+'</button>':'<button class="bsTopicTag ref" data-to-topic="'+e(x.topic)+'">'+e(clip(ownTopic(x),38))+'</button>')+
   (sourceTag&&changedSource(src)?'<small>原讨论已更新</small>':'')+
   (hasVersion?'<span class="bsRevision">'+count+' 版</span>':'')+
   (x.data.origin==='extension'||x.data.origin==='blend'?'<span class="bsRevision">'+(x.data.origin==='extension'?'延伸':'组合')+'</span>':'')+
   stamp(x.data.created)+starButton(x.root)+'</div>'+
   (heading?'<h3>'+e(heading)+'</h3>':'')+
   '<div class="bsVersionPick" hidden>比较用的是旧版。<button class="ref" data-use-latest>改用这版</button></div>'+
   '<p class="bsOriginal">'+e(expanded?txt:clip(txt,175))+'</p>'+
   (txt.length>175?'<button data-full="'+e(x.id)+'" aria-expanded="'+expanded+'" class="ref bsMore">'+(expanded?L.short:L.showAll)+'</button>':'')+
   (x.info?.tags?.length?'<div class="bsTags">'+x.info.tags.map(y=>'<button data-tag="'+e(y)+'"># '+e(y)+'</button>').join('')+'</div>':'')+
   (x.info?.question?'<p class="bsFollow">'+e(x.info.question)+'</p>':'')+
   (oldMatch?'<div class="bsHelp">关键词出现在旧版。</div>':'')+rationale(x.data.rationale)+versions(x)+
   '<div class="bsNoteTools"><button class="ref" data-arrange>'+i('spark',16)+L.organize+'</button>'+
   '<button class="bsPlain" data-revise>'+i('note',15)+L.revise+'</button><details class="bsTools"><summary>更多</summary><div>'+
   '<button class="bsPlain" data-archive>'+(x.archived?'恢复':'归档')+'</button><button class="bsPlain" data-branch>'+L.fork+'</button><button class="bsPlain" data-move>'+L.setGroup+'</button>'+
   '<button class="bsPlain" data-related>'+i('search',15)+L.similar+'</button><small class="bsSmallTime">'+stamp(x.data.created)+'</small>'+oldTopic+'</div></details></div></article>';
 }
 function calculate(){
  const {data}=ctx;
  const byGroup=scope==='topic';
  if(byGroup&&!data.groups.has(group))group=data.groups.keys().next().value;
  rows=(scope==='archived'?data.history:data.latestOnly).filter(x=>{
   if(byGroup&&x.topic!==group||scope==='star'&&!data.stars(x.root)||scope==='unfiled'&&x.topic)return false;
   return !query||data.families.get(x.root).some(y=>isText(y.search,query));
  });
  if(focus){const k=rows.findIndex(x=>x.id===focus);if(k>0)rows.unshift(...rows.splice(k,1));}
 }
 function topicsPanel(){
  if(scope!=='topic')return '';
  return '<aside class="bsGroups" aria-label="所有主题">'+(ctx.data.groups.size>8?'<input type="search" id="findTopic" aria-label="查找主题" placeholder="查找主题">':'')+[...ctx.data.groups].map(([k,entries])=>
   '<button aria-pressed="'+(k===group)+'" data-group="'+e(k)+'"><span>'+e(k||L.unfiled)+'</span><small>'+entries.length+'</small></button>').join('')+'</aside>';
 }
 function topicSummary(){
  if(scope!=='topic'||!rows.length)return '';
  const items=new Set((ctx.data.groups.get(group)||[]).map(r=>r.root));
  const recent=ctx.data.choices.find(c=>c.refs.some(x=>items.has(ctx.assigned(x.id)?.root)));
  return '<div class="bsGroupTitle"><h2>'+e(group||L.unfiled)+'</h2>'+
   (recent?'<div class="bsAnswer"><b>上次取舍</b><p>'+e(recent.data.why)+'</p>'+
    (recent.data.next?'<b>下次试法</b><p>'+e(recent.data.next)+'</p>':'')+
    '<small class="bsReceipts" data-status-for="'+e(recent.id)+'" data-rev="'+recent.rev+'" hidden></small>'+
     '<button class="ref" data-answer="'+e(recent.id)+'">查看取舍与项目答复'+i('chev',16)+'</button></div>':'')+'</div>';
 }
 function empty(){
  const any=ctx.data.latestOnly.length+ctx.data.history.length;
  if(scope==='archived'&&!query)return '<p>没有已归档的灵感。</p>';
  if(!any){const from=ctx.seeds();if(from)return from;}
  const message=!any?L.noNotes:query?'未找到匹配的灵感':scope==='star'?'还没有收藏的灵感':'没有待整理的灵感';
  return '<div class="bsEmpty">'+art('letter')+'<h2>'+message+'</h2>'+
   (any?'<button class="ref" data-reset>'+L.tryAgain+'</button>':'<p>'+e(L.noNotesTip)+'</p>'+ctx.nav('library','看脑暴成果','book','class="ref"'))+'</div>';
 }
 function sync(){
  const bar=$('#bsSelection');if(!bar)return;
  const chosen=list(),n=chosen.length;
  for(const input of $$('[data-pick]')){
   const x=ctx.assigned(input.dataset.pick),box=input.closest('[data-idea]');
   const older=chosen.find(r=>r.id!==x.id&&r.root===x.root);
   input.checked=selected.has(input.dataset.pick);input.disabled=!!older||n>=4&&!input.checked;box.classList.toggle('checked',input.checked);
   const notice=$('.bsVersionPick',box);
   notice.hidden=!older;
   $('[data-use-latest]',notice).onclick=()=>{replace(chosen.map(k=>k===older?x:k));sync();input.focus({preventScroll:true});};
  }
  bar.hidden=!n;
  const compact=(normal,label)=>'<span class="bsLong">'+normal+'</span><span class="bsShort">'+label+'</span>';
  bar.innerHTML='<b>'+L.batch+' '+n+' / 4</b><div class="bsChosen">'+chosen.map(x=>'<button title="移除 '+e(clip(title(x),40))+'" data-drop="'+e(x.id)+'">'+'<span>'+e(clip(title(x),9))+'</span>'+i('close',13)+'</button>').join('')+'</div>'+
   '<button id="bsClear" class="bsPlain" aria-label="'+e(L.clear)+'">'+compact(L.clear,'取消')+'</button><button id="bsBatch" class="bsPlain">'+compact(L.setGroup,'归类')+'</button><button id="bsToCompare" class="primary">'+compact(n>1?'比较想法':'探索新方向',n>1?'比较':'探索')+i('go',16)+'</button>';
  const old=chosen.some(x=>ctx.data.families.get(x.root)?.[0].id!==x.id);
  $('#bsBatch').hidden=old;
  for(const b of $$('[data-drop]',bar))b.onclick=()=>{pick(ctx.assigned(b.dataset.drop),false);sync();};
  $('#bsClear').onclick=()=>{replace([]);sync();};
  $('#bsBatch').onclick=()=>sortInto(chosen);
  $('#bsToCompare').onclick=()=>go('compare');
 }
 function save(){setState({notebookNotes:{scope,group,query,max,focus,open:[...open]}});}
 function filters(){
  return [['recent',L.byTime],['topic',L.byTopic],['star',L.fav],['unfiled',L.unfiled],['archived','已归档']].map(([id,x])=>'<button data-view="'+id+'" aria-pressed="'+(scope===id)+'">'+x+'</button>').join('');
 }
 function update(){
  calculate();save();
  for(const b of $$('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===scope));
  $('#howMany').textContent=rows.length+' 条';
  const pane=$('#bsBody');
  pane.classList.toggle('grouped',scope==='topic'&&rows.length+ctx.data.groups.size>0);
  pane.innerHTML=topicsPanel()+'<section class="bsFeed">'+topicSummary()+
   (rows.length?rows.slice(0,max).map(card).join(''):empty())+(max<rows.length?'<button id="moreThoughts">再看 '+Math.min(24,rows.length-max)+' 条</button>':'')+'</section>';
  $('#bsBySense').hidden=!query;
  ctx.bindSeeds();
  if($('[data-status-for]',pane))ctx.shared.refresh();
  const fallback=$('[data-reset]',pane);
  if(fallback)fallback.onclick=()=>{query='';scope='recent';$('#findIdeas').value='';update();};
  const more=$('#moreThoughts');
  if(more)more.onclick=()=>{const n=max;max+=24;update();$$('[data-pick]')[n]?.focus({preventScroll:true});};
  if($('#findTopic'))$('#findTopic').oninput=ev=>{
   for(const b of $$('[data-group]',pane))b.hidden=!isText(b.dataset.group||L.unfiled,ev.target.value);
  };
  for(const b of $$('[data-group]',pane))b.onclick=()=>{group=b.dataset.group;query='';$('#findIdeas').value='';max=24;focus=null;update();};
  for(const b of $$('[data-answer]',pane))b.onclick=()=>go('compare',{answer:b.dataset.answer});
  for(const b of $$('[data-to-topic]',pane))b.onclick=()=>{scope='topic';group=b.dataset.toTopic;query='';$('#findIdeas').value='';focus=null;update();};
  for(const b of $$('[data-origin]',pane))b.onclick=()=>origin(b.dataset.origin)?go('library',{discussion:b.dataset.origin}):ctx.error(L.noMatch);
  for(const b of $$('[data-focus]',pane))b.onclick=()=>{
   const x=ctx.assigned(b.dataset.focus),latest=ctx.data.families.get(x.root)?.[0];
   if(x.id===latest?.id)return go('ideas',{focus:x.id});
   dialog('当时引用的版本','<p class="bsHistorical">'+e(x.data.text)+'</p><div class="bsEnd"><button data-close>返回</button><button class="primary" id="bsSeeCurrent">看最新修订</button></div>','bsPop');
   $('#bsSeeCurrent').onclick=()=>{close();go('ideas',{focus:latest.id});};
  };
  const branch=x=>quick({parent:x.id,parentRev:x.rev,text:x.data.text,origin:'branch',question:x.topic});
  for(const b of $$('[data-fork]',pane))b.onclick=()=>branch(ctx.assigned(b.dataset.fork));
  for(const b of $$('[data-tag]',pane))b.onclick=()=>{query=b.dataset.tag;$('#findIdeas').value=query;focus=null;update();};
  for(const box of $$('[data-idea]',pane)){
   const x=ctx.assigned(box.dataset.idea);
   const tools=$('.bsTools',box);
   tools.addEventListener('toggle',()=>{
    if(tools.open)for(const open of $$('.bsTools[open]',pane))if(open!==tools)open.open=false;
   });
   tools.onkeydown=event=>{if(event.key==='Escape'){tools.open=false;$('summary',tools).focus();}};
   tools.onclick=ev=>{if(ev.target.closest('button'))tools.open=false;};
   $('[data-revise]',box).onclick=()=>quick({parent:x.id,parentRev:x.rev,text:x.data.text,origin:'revision',question:x.topic});
   $('[data-branch]',box).onclick=()=>branch(x);
   $('[data-arrange]',box).onclick=()=>organize(x);
   $('[data-archive]',box).onclick=handle(async()=>{
    if(!x.archived&&!confirm('归档后，旧比较、草稿和项目摘录仍会保留。'))return;
    await send('archive',{ref:ref(ctx.assigned(x.root)),active:!x.archived,expected:ctx.data.archived.get(x.root)?.rev||0});
    if(!x.archived)replace(list().filter(y=>y.root!==x.root));
    focus=null;save();await redraw();
   });
   $('[data-move]',box).onclick=()=>sortInto([x]);
   $('[data-related]',box).onclick=()=>related(x);
   const input=$('[data-pick]',box);
   if(x.archived){input.disabled=true;$('[data-revise]',box).hidden=true;$('[data-move]',box).hidden=true;}
   input.onchange=()=>{pick(x,input.checked);sync();};
   const toggle=$('[data-full]',box);
   if(toggle)toggle.onclick=()=>{
    if(open.has(x.id))open.delete(x.id);else open.add(x.id);
    const yes=open.has(x.id);$('.bsOriginal',box).textContent=yes?x.data.text:clip(x.data.text,175);
    toggle.setAttribute('aria-expanded',yes);toggle.textContent=yes?L.short:L.showAll;save();
   };
  }
  bindStars(pane,(id)=>{update();$('[data-star="'+id+'"]',pane)?.focus({preventScroll:true});});sync();
 }
 function draw(){
  const s=history.state?.notebookNotes||{};
  scope=s.scope||(ctx.tab==='topics'?'topic':'recent');query=s.query||'';group=s.group;open=new Set(s.open||[]);max=s.max||24;
  focus=Object.hasOwn(s,'focus')?s.focus:ctx.at().get('focus');
  if(focus){const x=ctx.assigned(focus);if(x){focus=ctx.data.families.get(x.root)?.[0].id;if(x.archived)scope='archived';}}
  const intake=read(mainKey);
  return '<div class="bsNotebook"><div class="bsHeadline"><h1>'+e(L.ideas)+'</h1><span id="howMany" aria-live="polite"></span></div>'+composer(intake,true)+
   '<div class="bsNoteNav" '+(!ctx.data.latestOnly.length&&!ctx.data.history.length?'hidden':'')+'><div class="bsScope">'+filters()+'</div><label class="bsSearch">'+i('search')+'<input type="search" id="findIdeas" maxlength="250" aria-label="'+L.find+'" placeholder="'+L.find+'" value="'+e(query)+'"><button type="button" id="bsBySense" title="按意思找" aria-label="按意思找" '+(!query?'hidden':'')+'>'+i('spark',17)+'按意思找</button></label></div>'+
   '<div id="bsBody"></div><div id="bsSelection" hidden></div></div>';
 }
 function bind(){
  bindComposer($('#fast'),read(mainKey),mainKey);update();
  const input=$('#findIdeas');
  input.oninput=()=>{query=input.value.trim();focus=null;max=24;$('#bsBySense').hidden=!query;update();};
  $('#bsBySense').onclick=()=>{
   const targets=ctx.data.latestOnly.filter(x=>scope==='recent'||scope==='topic'&&x.topic===group||scope==='star'&&ctx.data.stars(x.root)||scope==='unfiled'&&!x.topic);
   const ids=ctx.data.index(query,'',24).map(y=>y.row.id),score=x=>ids.indexOf(x.id)<0?1000:ids.indexOf(x.id);
   targets.sort((a,b)=>score(a)-score(b));
   if(!targets.length)return ctx.error('这个范围还没有灵感。');
   assist.rank(query,targets.map(x=>({id:x.id,label:title(x),text:x.data.text,excerpt:x.topic||clip(x.data.text,95)})),r=>go('ideas',{focus:r.id}));
  };
  for(const b of $$('[data-view]'))b.onclick=()=>{scope=b.dataset.view;focus=null;max=24;query='';input.value='';$('#bsBySense').hidden=true;update();};
 }
 return {draw,bind,quick};
}
