import {$,$$,esc as e,ico as i} from './pilot-common.js';
import {art} from './pilot-art.js';
import {L} from './pilot-language.js';
import {clip,isText} from './pilot-topics.js';
const date=id=>id.slice(3,7)+' / '+id.slice(7,9)+' / '+id.slice(9,11);
const phase={project:'项目已接收',prototype:'已有原型',concept:'方向已定',draft:'构想中',study:'方案推演',pending:'原讨论'};
const slim=()=>matchMedia('(max-width: 780px)').matches;
export function shelf(ctx){
 const {assist,docLink,pickedText,excerpt,starButton,bindStars,go,setState,handle,remote}=ctx;
 let scope,query,selected,open,details,visible,scrollY,returnY=0,serial=0,raw=new Map(),trace;
 function filters(){
  return '<div class="bsScope" aria-label="筛选讨论">'+[['all',L.all],['landed',L.landed],['open',L.open],['fav',L.fav]].map(([k,t])=>
   '<button data-scope="'+k+'" aria-pressed="'+(scope===k)+'">'+e(t)+'</button>').join('')+'</div>';
 }
 const mode=r=>scope==='all'||scope==='fav'&&ctx.data.stars(r.id)||scope==='landed'&&r.linked||scope==='open'&&['draft','study'].includes(r.stage)&&!!r.question;
 function matches(){
  visible=ctx.data.results.filter(r=>mode(r)&&(isText(r.search,query)||raw.has(r.id)));
  const hit=visible.find(r=>r.id===selected);
  if(!hit)selected=visible[0]?.id;
  details=hit||visible[0];if(!details)open=false;
 }
 function save(){
  setState({notebookResults:{query,scope,selected,open,scrollY,returnY,searched:[...raw.keys()]}});
 }
 function rows(){
  const empty='<div class="bsNone"><p>'+(scope==='fav'&&!query?'还没有收藏讨论。':L.noMatch)+'</p><button class="ref" data-reset>'+e(L.tryAgain)+'</button></div>';
  return visible.map(x=>'<button class="bsBook" data-discussion="'+e(x.id)+'" aria-current="'+(x.id===selected)+'">'+art(x.art,true)+
   '<span class="bsBookText"><strong>'+e(x.title)+'</strong><small>'+e(raw.get(x.id)||x.line||x.kind)+'</small></span>'+
   (ctx.data.stars(x.id)?i('bookmark',15):'')+'</button>').join('')||empty;
 }
 function historyLink(x){
  if(!trace||trace.session!==x.id||x.stale||!x.linked&&x.stage!=='pending')return '';
  return '<details class="bsHistory"><summary>项目交接原件</summary><p>这里保留当时的约定和后续改动记录。</p>'+ctx.nav('trace','逐项查看','book','class="ref"')+'</details>';
 }
 function content(x){
  if(!x)return '<div class="bsBlank" aria-live="polite">'+i('search',28)+'<p>试试另一个关键词</p></div>';
  const full=!!x.rev,extra=ctx.data.latestOnly.filter(y=>y.data.source?.id===x.id);
  const statement=x.stage==='draft'||x.stage==='study'?L.idea:L.agreement;
  return '<article class="bsPaper" data-result="'+e(x.id)+'"><div class="bsPaperBar">'+
   '<button class="ref bsReturn" id="bsReturn">'+i('back')+L.allFindings+'</button><div class="bsMeta">'+e(x.kind)+'<span></span>'+e(date(x.id))+'</div>'+
   starButton(x.id)+'</div><div class="bsTitleWell"><div><h1>'+e(x.title)+'</h1>'+(x.line?'<p class="bsDek">'+e(x.line)+'</p>':'')+'</div>'+art(x.art)+'</div>'+
   (full?'<div class="bsText"><p class="bsScene">'+e(x.scene)+'</p>'+
    '<h2>'+e(statement)+'</h2><p>'+e(x.agreed)+'</p>'+(x.later?'<p>'+e(x.later)+'</p>':'')+
    (x.via?'<div class="bsAfter">'+i('link',17)+'<div><h3>'+e(phase[x.stage])+'</h3><p>'+e(x.via)+'</p></div></div>':x.projectChanged?'<p class="bsChanged">'+e(L.destination)+'</p>':'')+
    (x.walk?'<section class="caseStudy"><small>试着走一遍</small><h2>'+e(x.walk[0])+'</h2><p>'+e(x.walk[1])+'</p><h3>可以这样验证</h3><p>'+e(x.walk[2])+'</p></section>':'')+
    '<div class="bsQuestion"><h3>'+e(L.prompt)+'</h3><p>'+e(x.question)+'</p></div></div>':'<p class="bsFallback">'+e(x.stale?L.stale:L.rawOnly)+'</p>')+
    '<div class="bsPaperActions"><button class="primary" id="bsExtract">'+i('plus')+e(L.excerpt)+'</button>'+
    (full?'<button class="bsPlain" id="bsAsk">'+i('spark')+e(L.question)+'</button>':'')+
    (full?'':docLink('session:'+x.id,L.archive))+'</div>'+
    (extra.length?'<div class="bsCross"><h3>从这里摘出的灵感</h3>'+extra.map(r=>'<button class="ref" data-trail="'+e(r.id)+'">'+e(clip(r.label,48))+i('chev')+'</button>').join('')+'</div>':'')+
    (full?'<details class="bsHistory"><summary>原文与出处</summary>'+docLink('session:'+x.id,'查看原始记录','data-rev="'+e(x.rev)+'"')+'<div id="bsTraceLink">'+historyLink(x)+'</div></details>':'<div id="bsTraceLink">'+historyLink(x)+'</div>')+
   '</article>';
 }
 function current(){
  if(!$('#bsDetail'))return;
  $('#bsDetail').innerHTML=content(details);
  $('#bsShelf').classList.toggle('isOpen',open&&!!details);
  if(!details)return;
  const x=details;
  $('#bsReturn').onclick=()=>{
   open=false;save();current();
   const row=$('.bsBook[aria-current=true]');
   if(!row)return;
   window.scrollTo(0,returnY);
   row.focus({preventScroll:true});
   const area=row.getBoundingClientRect();
   if(area.top<0||area.bottom>innerHeight)row.scrollIntoView({block:'nearest'});
  };
  const passage=()=>pickedText($('.bsText'),$('.bsTitleWell'));
  $('#bsExtract').onclick=handle(ev=>excerpt({session:x.id,sessionHash:x.rev,question:x.title,
   text:x.rev?[x.line,x.agreed].join('\n'):'',origin:'extract'},passage(),ev.currentTarget));
  if($('#bsAsk'))$('#bsAsk').onclick=()=>assist.query(passage()||[x.title,x.line,x.scene,x.agreed,x.later,x.via,x.question].filter(Boolean).join('\n'),x.title);
  for(const y of $$('[data-trail]'))y.onclick=()=>go('ideas',{focus:y.dataset.trail});
  bindStars($('#bsDetail'),()=>{
   redraw();$('#bsDetail .bsStar')?.focus({preventScroll:true});
  });
 }
 function change(id,fromRank=false){
  if(fromRank&&!visible.some(x=>x.id===id)){
   query='';scope='all';raw.clear();$('#bsQuery').value='';
  }
  if(slim()&&!open)returnY=window.scrollY;
  selected=id;open=true;
  if(slim())window.scrollTo(0,0);
  if(fromRank)redraw();else{
   matches();save();current();
   for(const item of $$('[data-discussion]'))item.setAttribute('aria-current',String(item.dataset.discussion===id));
  }
  if(slim())$('#bsReturn')?.focus({preventScroll:true});
  else if(!fromRank&&window.scrollY>100)window.scrollTo(0,0);
  if(fromRank&&!slim())$('.bsBook[aria-current=true]')?.scrollIntoView({block:'nearest'});
 }
 function redraw(){
  matches();save();
  const pane=$('#bsList');
  pane.innerHTML=rows();pane.scrollTop=scrollY;
  for(const b of $$('[data-discussion]',pane))b.onclick=()=>change(b.dataset.discussion);
  pane.onscroll=()=>{if(!pane.isConnected)return;scrollY=pane.scrollTop;save();};
  if($('[data-reset]',pane))$('[data-reset]',pane).onclick=()=>{scope='all';query='';raw.clear();$('#bsQuery').value='';redraw();$('#bsQuery').focus();};
  $('#bsTotal').textContent=visible.length+' 篇';
  for(const b of $$('[data-scope]'))b.setAttribute('aria-pressed',String(scope===b.dataset.scope));
  $('#bsAdvanced').hidden=!query.trim();
  current();
 }
 async function draw(){
  const ticket=++serial;raw=new Map();trace=null;
  const last=history.state?.notebookResults||{};
  query=last.query||'';scope=last.scope||'all';selected=last.selected||ctx.at().get('discussion');open=last.open??!!selected;scrollY=last.scrollY||0;returnY=last.returnY||0;
  if(query&&last.searched?.length){
   // Reconfirm previous local hits after navigation. Never replay stale body text.
   for(const row of ctx.data.results){
    if(!last.searched.includes(row.id)||isText(row.search,query))continue;
    let doc;try{doc=await remote(row.id);}catch{continue;}
    if(ticket!==serial)return '';
    if(doc.note.toLowerCase().includes(query.toLowerCase()))raw.set(row.id,'原文包含「'+query+'」');
   }
  }
  matches();
  return '<section id="bsShelf" class="bsShelf'+(open&&details?' isOpen':'')+'"><aside class="bsIndex" aria-label="讨论目录"><div class="bsIndexTop"><h2>'+e(L.library)+'</h2><span id="bsTotal" aria-live="polite">'+visible.length+' 篇</span></div>'+
   '<label class="bsSearch">'+i('search')+'<input id="bsQuery" type="search" autocomplete="off" aria-label="'+L.discussionSearch+'" placeholder="'+L.discussionSearch+'" maxlength="250" value="'+e(query)+'"></label>'+
   '<div id="bsAdvanced" hidden><button id="bsSemantic" class="ref">'+i('spark',16)+e(L.look)+'</button><button id="bsOriginal" class="ref">搜原文</button></div>'+
   filters()+'<div class="bsList" id="bsList"></div></aside><section id="bsDetail" aria-label="讨论内容"></section></section>';
 }
 function bind(){
  const input=$('#bsQuery');
  input.oninput=()=>{
   ++serial;query=input.value.trim();open=false;selected=null;scrollY=0;raw.clear();redraw();
  };
  for(const b of $$('[data-scope]'))b.onclick=()=>{++serial;scope=b.dataset.scope;open=false;scrollY=0;redraw();};
  $('#bsSemantic').onclick=()=>{
   const rows=ctx.data.results.filter(r=>r.rev&&mode(r)).map(r=>({id:r.id,label:r.title,text:[r.title,r.kind,r.line,r.agreed,r.question].join(' '),excerpt:r.line}));
   if(!rows.length)return ctx.error('当前筛选下没有可查的导读。');
   assist.rank(query,rows,r=>change(r.id,true));
  };
  $('#bsOriginal').onclick=handle(async()=>{
   const token=++serial,term=query,button=$('#bsOriginal');let failed=0;
   button.disabled=true;button.textContent='正在查找…';
   try{
    for(const x of ctx.data.results){
     if(!mode(x)||isText(x.search,term))continue;
     let doc;try{doc=await remote(x.id);}catch{failed++;continue;}
     if(token!==serial||!input.isConnected)return;
     const k=doc.note.toLowerCase().indexOf(term.toLowerCase());
     if(k>=0)raw.set(x.id,'…'+doc.note.slice(Math.max(0,k-8),k+term.length+18).replace(/[#*\n>|]/g,' ')+'…');
    }
    if(token===serial&&input.isConnected){redraw();ctx.report(failed?'有 '+failed+' 篇原文暂时无法读取。':'已在本机检索原文');}
   }finally{button.disabled=false;button.textContent='搜原文';}
  });
  redraw();
  if(ctx.data.results.some(r=>r.linked))import('./pilot-common.js').then(m=>m.get('trace')).then(info=>{
   if(!input.isConnected||!Array.isArray(info.rows))return;
   trace=info;if(details?.id===trace.session){const target=$('#bsTraceLink');if(target)target.innerHTML=historyLink(details);}
  }).catch(()=>{});
 }
 return {draw,bind};
}
