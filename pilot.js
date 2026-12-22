import {$,$$,esc as e,ico as i,T,labels,request,get,send,nid,dateTag,saveFile,safe} from './pilot-common.js';
import {inbound} from './pilot-brief.js';
import {reviewUrl,progressStrip,renderJSON,setupJSON,catalogSearch,decisionIndex,bindIndex} from './pilot-detail.js';
import {renderMarkdown} from '/markdown-view.js';

labels();
const panel=$('#surface'),pop=$('#pop'),host=$('#host');
let reader,sceneReturn;
let currentDoc,about,role,source,trace,feed,library,tab,version=0,timer,loading=false,assets,findPos=-1,returnTarget;
let noteEditor,activeGame=null;
const clipped=(s,n=110)=>s?.length>n?s.slice(0,n)+'…':s;
const revision=x=>e((x||'').slice(0,10));
const args=()=>new URL(location.href).searchParams;
const href=(tab,p={})=>'/pilot?'+new URLSearchParams({tab,...p});
const nav=(tab,label,symbol,attrs='')=>'<a href="'+e(href(tab))+'" data-route '+attrs+'>'+(symbol?i(symbol):'')+e(label)+'</a>';
const motionUrl=()=>about.motionHref;
const docLink=(id,label,attrs='')=>'<button class="ref" data-document="'+e(id)+'" '+attrs+'>'+e(label)+i('chev',16)+'</button>';
function report(msg,fail=false){
 const p=pop.open&&fail?$('#fault'):$('#notice');clearTimeout(timer);
 p.hidden=!msg;p.textContent=msg;p.classList.toggle('error',fail);
 if(msg&&!fail)timer=setTimeout(()=>{p.hidden=true;},4500);
}
const error=msg=>report(msg,true);
const handle=fn=>safe(fn,error);
function dialog(title,html,klass=''){
 $('#fault').hidden=true;$('#popTitle').textContent=title;$('#dialogBody').innerHTML=html;
 pop.className='pop '+klass;if(!pop.open)pop.showModal();pop.scrollTop=0;
}
function close(){if(pop.open)pop.close();}
function frame(title,sub='',tools=''){
 return '<div class="headline"><div><h1>'+e(title)+'</h1>'+(sub?'<p>'+e(sub)+'</p>':'')+'</div>'+tools+'</div>';
}
function docMeta(id){return source.documents.find(d=>d.id===id);}
function mounted(){return role!=='ideas'&&about.facts?.known&&!!source.selectedBuild;}
function playBtn(t=T.launch){
 return '<button class="primary play" data-play '+(!source.selectedBuild?'disabled':'')+'>'+i('play')+e(t)+'</button>';
}
const unavailableBuild=()=>role==='wind'&&!about.example?'当前没有可验证的试玩版本，仍可查阅已登记的资料。':T.badBuild;
const publicBuild=()=>source.selectedBuild?'<span class="buildName">'+e(source.selectedBuild.id)+'</span>':'<span class="warn">'+e(unavailableBuild())+'</span>';
function header(){
 const R=about.reader;
 const blade=role==='blade',ideas=role==='ideas';
 const entries=ideas?['library','ideas','compare'].map(k=>[k,library.labels[k]]):blade?
  [['overview',R.project],['library',R.manual],['trace',R.story],['assets',R.assets]]:
  about.projectView?[['overview','项目'],['library','项目手册'],['notes',T.windNotes]]:
  [['overview',T.windFirst],['notes',T.windNotes],['library',T.library]];
 $('#brand').innerHTML=i(ideas?'spark':blade?'mark':'wind',26)+'<span>'+e(source.name)+'</span>';
 $('#tabs').innerHTML=entries.map(([id,label])=>nav(id,label,null,id===(tab==='doc'||ideas&&tab==='trace'?'library':ideas&&tab==='topics'?'ideas':tab)?'aria-current="page"':'')).join('');
 const quick=$('#quick');
 quick.hidden=ideas&&(tab==='topics'||tab==='ideas');
 if(blade){
  quick.className='ref';quick.textContent=sceneReturn?'回到刚才的动作':R.motion;quick.onclick=()=>{location.href=sceneReturn||motionUrl();};
  const link=$('#ownerLink');link.hidden=!source.studio.ownerHref;
  if(!link.hidden){link.href=source.studio.ownerHref;link.innerHTML=e(R.owner)+i('go',15);}
  $('.topTools').append(link);$('#refresh').hidden=true;
 }
 else if(ideas){quick.innerHTML=i('plus')+e(T.write);quick.onclick=()=>library.quick();}
 else{quick.innerHTML=i('play')+e(T.launch);quick.onclick=handle(launch);quick.disabled=!source.selectedBuild;}
 document.title=source.name+' · '+(entries.find(x=>x[0]===tab)?.[1]||T.openSource);
}
function screenshot(){
 if(about.example)return '<button class="still" data-play aria-label="'+e(T.launch)+'"><img src="/cover.png" alt="'+e(source.name)+'"><span>'+i('play',26)+'</span></button>';
 return about.art?'<button class="still" data-play '+(!source.selectedBuild?'disabled':'')+' aria-label="'+e(T.launch)+'"><img src="'+about.art+'" alt="'+e(source.name+' '+source.selectedBuild?.id)+'"><span>'+i('play',26)+'</span></button>':'';
}
function staleIntro(){
 if(role==='wind')return frame(source.name,'',playBtn())+'<div class="gate"><h2>'+e(unavailableBuild())+'</h2>'+nav('library',T.library,'book')+'</div>';
 return frame(source.name,'',playBtn())+'<div class="gate"><h2>'+e(T.uncertain)+'</h2><p>'+publicBuild()+'</p>'+docLink('entry',T.openSource)+'</div>';
}
function blade(){
 return reader.overview(about,playBtn(about.reader.play),screenshot());
}
function wind(){
 if(about.projectView){
  const status=(source.nativeFacts||[]).map(([key,value])=>'<li class="point"><b>'+e(key)+'</b><small>'+e(value)+'</small></li>').join('');
  const first=source.documents.find(d=>['entry','project-entry.md'].includes(d.id));
  const changes=source.documents.find(d=>['decisions','decisions-and-issues.md'].includes(d.id));
  return '<section class="lead"><div class="intro"><div class="live">'+publicBuild()+'</div><h1>'+e(source.name)+'</h1><div class="row">'+playBtn()+nav('library','项目手册','book','class="ref"')+'</div></div></section>'+
   '<section class="pathBlock"><div class="row apart"><h2>当前状态</h2>'+docLink('project-state','查看原文')+'</div><ol>'+status+'</ol></section>'+
   '<div class="duet"><section><h2>项目资料</h2><div class="row">'+(first?docLink(first.id,first.title):nav('library','全部资料','book'))+(changes?docLink(changes.id,'设计演变'):'')+'</div></section><section><h2>试玩笔记</h2>'+nav('notes','查看本机记录','note')+'</section></div>';
 }
 if(!mounted())return staleIntro();
 return '<section class="lead windLead">'+screenshot()+'<div class="intro"><div class="live"><span></span>'+e(T.windFirst)+publicBuild()+'</div>'+
  '<h1>'+e(source.name)+'</h1><h2>'+e(about.example?T.windStage:'首次试玩')+'</h2><p>'+e(about.example?T.windIntro:'先记录自己的判断。试玩之后再查阅项目资料。')+'</p><div class="row">'+playBtn()+nav('notes',T.windNotes,'note','class="ref"')+'</div></div></section>'+
  '<div class="duet"><section><h2>'+e(T.openGame)+'</h2><p>'+(about.example?'点选物件和信箱，留意每次投信后收到的回音。':'按游戏内说明操作。试玩笔记可随时打开。')+'</p></section><section><h2>'+e(T.now)+'</h2><p>'+e(about.facts.first?T.windIssue:T.phaseUnknown)+'</p>'+nav('library',T.library,'book','class="ref"')+'</section></div>';
}
const seen=()=>about?.projectView||sessionStorage.getItem('wind:revealed')==='1';
const showDocs=()=>about?.projectView||sessionStorage.getItem('wind:show')==='1';
const deliveries=inbound({handle,frame,nav,report,permitted:()=>role==='blade'||role==='wind'&&showDocs()});
$('#briefBtn').onclick=()=>go('briefs');
function gate(){
 return '<section class="gate"><div class="crest">'+i('book',28)+'</div><h1>'+e(T.windGate)+'</h1><p class="faint">'+e(T.revealMemo)+'</p><div class="row">'+playBtn()+'<button id="reveal">'+e(T.windReveal)+'</button></div></section>';
}
function documentCatalog(){
 if(role==='wind'&&!showDocs())return gate();
 const groups=[[T.overview,['entry','decisions','receipt','original']],[T.groupDesign,['design','frozen','brief','third','principles','scope','intro','entities']],[T.groupPlay,['delivery','guide']],[T.groupConfig,['weapons','balance','maintenance','project-state']]];
 const grouped=new Set(groups.flatMap(([,ids])=>ids));
 const extra=source.documents.filter(d=>!grouped.has(d.id));
 if(extra.length)groups.push(['已登记资料',extra.map(d=>d.id)]);
 return frame(about.projectView?'项目手册':T.library,source.name+(source.selectedBuild?'　·　'+source.selectedBuild.id:''),role==='wind'&&!about.projectView?'<button id="hideAnswers">'+i('close')+e(T.windHide)+'</button>':playBtn())+
  '<label class="fieldSearch">'+i('search')+'<input type="search" id="doc-filter" data-filter placeholder="'+e(T.docLook)+'" aria-label="'+e(T.docLook)+'"></label>'+
  '<div class="indexGrid">'+groups.map(([title,ids])=>{
   const docs=ids.map(docMeta).filter(Boolean);
   if(!docs.length)return '';
   return '<section class="group"><h2>'+e(title)+'</h2>'+docs.map(d=>'<button class="file" data-document="'+e(d.id)+'">'+i('file')+'<strong>'+e(d.title)+'</strong><span>'+e(d.format==='json'?'JSON':'')+'</span>'+i('chev',16)+'</button>').join('')+'</section>';
  }).join('')+'</div><div id="fulltext"></div><p hidden id="none">'+e(T.noHits)+'</p>';
}
function markMatch(q){
 const body=$('#nativeTree')?($('#nativeTree').hidden?$('#nativeRaw'):$('#nativeTree')):$('#text');if(!body)return;
 for(const n of $$('mark.hit',body))n.replaceWith(document.createTextNode(n.textContent));
 body.normalize();findPos=-1;
 if(q){
  const scan=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
  const nodes=[];while(scan.nextNode())if(scan.currentNode.nodeValue.toLocaleLowerCase().includes(q.toLocaleLowerCase()))nodes.push(scan.currentNode);
  let total=0;
  for(const n of nodes){
   const value=n.nodeValue,fragment=document.createDocumentFragment();let offset=0;
   for(const m of value.matchAll(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'igu'))){
    const mark=document.createElement('mark');mark.className='hit';mark.textContent=m[0];
    fragment.append(value.slice(offset,m.index),mark);offset=m.index+m[0].length;if(++total>=1200)break;
   }
   fragment.append(value.slice(offset));n.replaceWith(fragment);if(total>=1200)break;
  }
 }
 nextMatch(true);
}
function nextMatch(scroll=true){
 const hits=$$('#text mark.hit').filter(m=>!m.closest('[hidden]'));
 for(const v of hits)v.classList.remove('current');
 if(!hits.length){$('#hit-count').textContent=$('#find').value?'0':'';return;}
 findPos=(findPos+1)%hits.length;hits[findPos].classList.add('current');
 $('#hit-count').textContent=(findPos+1)+' / '+hits.length;
 for(let p=hits[findPos].parentElement;p&&p!==document.body;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
 if(scroll)hits[findPos].scrollIntoView({block:'center'});
}
function wrapTables(){
 for(const table of $$('#text table')){
  const box=document.createElement('div');box.className='scrollTable';box.tabIndex=0;table.before(box);box.append(table);
  for(const row of $$('tbody tr',table)){
   [...row.cells].forEach((cell,n)=>{cell.dataset.label=table.tHead?.rows[0]?.cells[n]?.textContent||'';});
  }
 }
}
function remember(){
 const s={...history.state,top:scrollY,focus:document.activeElement?.dataset?.spot,
  topicScroll:$('.topicsScroll')?.scrollTop,shown:$$('[data-idea]').length,expanded:$$('[data-full][aria-expanded="true"]').map(b=>b.dataset.full),
  rail:$('.rail')?.scrollTop,scroll:$$('.scrollTable').map(el=>el.scrollLeft),find:$('#find')?.value||'',filters:$$('[data-filter]').map(x=>x.value)};
 history.replaceState(s,'');
}
function stepBack(){if(history.state?.step>0)history.back();else go('library');}
function addSpots(){
 $$('#surface button,#surface a').forEach((el,k)=>{el.dataset.spot=String(k);});
}
function renderDoc(rec){
 const original=rec.format==='markdown'?renderMarkdown(rec.note,{module:source,record:rec}):rec.format==='json'?renderJSON(rec):'<pre>'+e(rec.note)+'</pre>';
 return '<div class="readerBar"><button class="ref" id="back">'+i('back')+e(T.returnSource)+'</button><div class="fieldSearch">'+i('search')+
  '<input id="find" type="search" aria-label="'+e(T.readSearch)+'" placeholder="文内查找"><small id="hit-count"></small><button id="nextHit" aria-label="'+e(T.hits)+'">'+i('go')+'</button></div></div>'+
  '<div class="reader"><aside><h3>'+e(rec.title)+'</h3><small>'+revision(rec.rev)+'</small><div id="outline"></div><details><summary>'+e(T.versions)+'</summary><p>'+e(rec.sourcePath)+'</p><code>'+e(rec.rev)+'</code></details></aside><article id="text">'+original+'</article></div>';
}
async function documentPage(id,rev,token){
 if(role==='wind'&&!showDocs())return gate();
 const rec=await request('/api/record?'+new URLSearchParams({id,...(rev?{rev}:{})}));
 if(token!==version)return;
 const p=args();p.set('rev',rec.rev);history.replaceState(history.state,'','/pilot?'+p);
 document.title=rec.title+' · '+source.name;
 currentDoc=rec;return renderDoc(rec);
}
function activateReader(){
 wrapTables();
 const hs=$$('#text h1,#text h2,#text h3');
 $('#outline').innerHTML=hs.filter(x=>x.tagName!=='H1'||hs.length===1).slice(0,90).map(h=>'<button class="toc '+h.tagName+'" data-jump="'+e(h.id)+'">'+e(h.textContent)+'</button>').join('');
 $('#find').oninput=()=>markMatch($('#find').value.trim());
 setupJSON(currentDoc,$('#find').oninput);
 $('#find').onkeydown=event=>{if(event.key==='Enter')nextMatch();};
 $('#nextHit').onclick=()=>nextMatch();$('#back').onclick=stepBack;
}
export function traceHTML(data,projectSide){
 const param=args().get('item')||'DEC-003',selected=data.rows.find(x=>x.id===param)??data.rows[0];
 const
 links=projectSide?[docLink('original',T.traceThen,'data-rev="'+data.rev.original+'"'),docLink('receipt',T.traceHead,'data-rev="'+data.rev.receipt+'"'),docLink('decisions',T.traceNow,'data-rev="'+data.rev.decisions+'"')]:
 [docLink('session:'+data.session,T.sourceReturn),nav('library',T.shelf,'book','class="ref"')];
 const row=x=>'<button class="pointer" data-dec="'+e(x.id)+'" aria-pressed="'+(selected.id===x.id)+'"><small>'+e(x.id)+'</small><span>'+e(clipped(x.source,52))+'</span></button>';
 return frame(T.trace,'雾港信号　·　'+data.id+' / '+data.version,'<div class="row traceLinks">'+links.join('')+'</div>')+
 '<div class="tracePane"><div class="pick"><label class="fieldSearch">'+i('search')+'<input id="lookup" type="search" data-filter aria-label="'+e(T.traceFind)+'" placeholder="'+e(T.traceFind)+'"></label>'+
 '<div class="rail">'+data.rows.map(row).join('')+'</div><p hidden id="none">'+e(T.noHits)+'</p></div><div id="detail"></div></div>'+decisionIndex(data,projectSide,docLink);
}
function setDetail(id){
 const selected=trace.rows.find(r=>r.id===id)??trace.rows[0],s=selected.override;
 for(const b of $$('.traceLinks [data-document]'))b.dataset.match=b.dataset.document==='decisions'?(s?.id||''):(b.dataset.document.startsWith('session:')?'':selected.id);
 $$('.pointer').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dec===id)));
 const section=(label,title,body,tail='')=>'<section><span class="badge">'+e(label)+'</span><h2>'+e(title)+'</h2><p>'+e(body)+'</p>'+(tail?'<p class="faint">'+e(tail)+'</p>':'')+'</section>';
 $('#detail').innerHTML=section(selected.id,T.traceThen,selected.source,selected.scope)+
 section(trace.id,T.traceHead,selected.receipt)+
 (s?section(s.id,T.traceNow,s.text.at(-1),s.text[0]):'')+
 '<details><summary>'+e(T.versions)+'</summary>'+Object.values(trace.rev).map(h=>'<code>'+e(h)+'</code>').join('')+'</details>';
}
function traceFilter(){
 bindIndex(trace);
 setDetail(args().get('item')??'DEC-003');
 $('#lookup').oninput=()=>{
  const search=$('#lookup').value.trim().toLowerCase();
  for(const b of $$('.pointer'))b.hidden=!JSON.stringify(trace.rows.find(r=>r.id===b.dataset.dec)).toLowerCase().includes(search);
  for(const d of $$('[data-rule]'))d.hidden=!JSON.stringify(trace.decisions.find(r=>r.id===d.dataset.rule)).toLowerCase().includes(search);
  $('.pdec').hidden=!$('[data-rule]:not([hidden])');
  $('#none').hidden=!!$('.pointer:not([hidden])')||!$('.pdec').hidden;
  const first=$('.pointer:not([hidden])');
  if(search&&first&&!$('.pointer[aria-pressed="true"]:not([hidden])'))setDetail(first.dataset.dec);
  $('.tracePane').classList.toggle('noneLeft',!first);
 };
 for(const b of $$('.pointer'))b.onclick=()=>{
  history.replaceState(history.state,'',href('trace',{item:b.dataset.dec}));setDetail(b.dataset.dec);
  if(innerWidth<780)$('#detail').scrollIntoView({block:'start'});
 };
}
const notes=()=>feed.items.filter(x=>x.id.startsWith('p2-wind-note-')).sort((a,b)=>JSON.parse(b.note).updated.localeCompare(JSON.parse(a.note).updated));
const fold={before:T.before,after:T.after,surprise:T.surprise,next:T.plan};
const memoHead=v=>'<small>'+e(v.build.id)+' · '+revision(v.build.hash)+'　'+e(v.seen?T.exposed:T.notSeen)+'</small>';
const exposure={unknown:T.notTold,new:T.notYet,known:T.knownAlready};
function priorState(v){
 return '<div class="evidence">'+e(T.knownSelf)+'　'+e(exposure[v.prior||'unknown'])+
  (v.seenAtStart===false&&v.seen?'<p>'+e(T.startBefore)+'</p>':v.exposedHere&&!v.seen?'<p>'+e(T.exposureElsewhere)+'</p>':'')+'</div>';
}
function windNotes(){
 return frame(T.windNotes,T.windAdvice,'<div class="row">'+playBtn()+'<button data-new>'+i('plus')+e(T.startNew)+'</button></div>')+
  (notes().length?'<div class="memoTools"><label class="fieldSearch">'+i('search')+'<input data-filter id="memoFind" aria-label="'+e(T.findMemo)+'" type="search" placeholder="'+e(T.findMemo)+'"></label>'+
   '<button id="pairMemos" disabled>'+e(T.compareMemo)+'　0/2</button></div><p class="faint">'+e(T.seenLimit)+'</p><div class="notes">'+notes().map(x=>{
   const v=JSON.parse(x.note);
   return '<article data-memo="'+e(x.id)+'"><div class="row apart">'+memoHead(v)+'<label class="chooseMemo"><input type="checkbox" value="'+e(x.id)+'">'+e(T.showNote)+'</label></div>'+
    '<time>'+dateTag(x)+'</time>'+priorState(v)+
    Object.entries(fold).filter(([k])=>v[k]).map(([k,label])=>'<h3>'+e(label)+'</h3><p>'+e(v[k])+'</p>').join('')+
    '<div class="row">'+(source.selectedBuild?.hash===v.build.hash?'<button data-edit="'+e(x.id)+'">'+i('note')+e(T.edit)+'</button><button data-resume-memo="'+e(x.id)+'">'+i('play')+e(T.resumeMemo)+'</button>':'')+
    '<button class="ref" data-export="'+e(x.id)+'">'+i('download')+e(T.exportCopy)+'</button></div></article>';
  }).join('')+'</div>':'<div class="gate">'+i('note',28)+'<h2>'+e(T.before)+'</h2><button data-new>'+e(T.startNew)+'</button></div>');
}
function memo(x){
 const v=x?JSON.parse(x.note):{},build=v.build||activeGame||source.selectedBuild;
 if(!build)return error(T.badBuild);
 const slot=x?x.id.slice('p2-wind-note-'.length):nid(),key='memo:'+(x?slot:'new:'+build.hash);
 const temp=JSON.parse(sessionStorage.getItem(key)||'null')||v;
 const history=feed?.items?.some(x=>x.id==='p2-wind-answers-seen')&&!seen();
 dialog(T.windNotes,'<form id="memo">'+memoHead({build,seen:seen()||v.seen})+
  (history?'<p class="faint">'+e(T.exposureElsewhere)+'</p>':'')+
  '<label class="memoPrior">'+e(T.firstTime)+'<select name="prior">'+Object.entries(exposure).map(([k,label])=>'<option value="'+k+'" '+(k===(temp.prior||'unknown')?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></label>'+
  Object.entries(fold).map(([k,label])=>'<label>'+e(label)+'<textarea name="'+k+'" rows="2" maxlength="2000">'+e(temp[k])+'</textarea></label>').join('')+
  '<p class="faint">'+e(T.windCare)+'</p><div class="row"><button class="primary" type="submit">'+e(T.submit)+'</button>'+(x?'<button type="button" id="clone">'+e(T.startNew)+'</button>':'')+
  '<button type="button" data-close>'+e(activeGame?T.resumePlay:T.cancel)+'</button></div></form>');
 const form=$('#memo');
 const inputs=()=>Object.fromEntries(new FormData(form));
 form.oninput=()=>sessionStorage.setItem(key,JSON.stringify(inputs()));
 const store=handle(async(copy)=>{
  const next=copy?nid():slot,expected=!copy&&x?x.rev:0;
  let saved;
  try{saved=await send('draft',{...inputs(),slot:next,expected,seen:seen()||v.seen||false,build:build.hash});}
  catch(err){if(x&&!copy&&/冲突|revision|conflict|版本/.test(err.message))throw Error(T.versionConflict);throw err;}
  sessionStorage.removeItem(key);close();report(T.windSaved);feed=await get('feed');noteEditor=saved.id;
  if(tab==='notes')await render(true);
 });
 form.onsubmit=ev=>{ev.preventDefault();store(false);};
 if(x)$('#clone').onclick=()=>store(true);
 $('textarea',form).focus();
}
function wireNotes(){
 const selected=()=>$$('[data-memo] input:checked').map(x=>notes().find(r=>r.id===x.value));
 if($('#pairMemos')){
  const update=()=>{
   const picked=selected();
   $('#pairMemos').disabled=picked.length!==2;
   $('#pairMemos').textContent=T.compareMemo+'　'+picked.length+'/2';
   for(const box of $$('[data-memo] input'))box.disabled=picked.length===2&&!box.checked;
  };
  for(const box of $$('[data-memo] input'))box.onchange=update;
  $('#memoFind').oninput=ev=>{
   const q=ev.target.value.trim().toLowerCase();
   for(const item of $$('[data-memo]'))item.hidden=!$('input',item).checked&&!item.textContent.toLowerCase().includes(q);
  };
  $('#pairMemos').onclick=()=>{
   const rows=selected();if(rows.length!==2)return;
   const data=rows.map(x=>JSON.parse(x.note));
   dialog(T.answerCompare,'<p class="faint">'+e(data[0].build.hash===data[1].build.hash?T.sameVersion:T.otherVersion)+'</p>'+
    '<div class="matchMemos">'+data.map((v,n)=>'<div class="memoColumn">'+memoHead(v)+'<time>'+dateTag(rows[n])+'</time>'+priorState(v)+'</div>').join('')+
    Object.entries(fold).map(([k,label])=>'<h3>'+e(label)+'</h3>'+data.map(v=>'<p>'+e(v[k]||'—')+'</p>').join('')).join('')+'</div>','memoReview');
  };
 }
 for(const b of $$('[data-resume-memo]'))b.onclick=handle(async()=>{
  const value=b.dataset.resumeMemo;
  dialog(T.keepPlaying,'<p>'+e(T.scopeMemo)+'</p><div class="row"><button data-close>'+e(T.cancel)+'</button><button id="confirmContinue" class="primary">'+e(T.launch)+'</button></div>');
  $('#confirmContinue').onclick=handle(async()=>{close();noteEditor=value;await launch();});
 });
 for(const b of $$('[data-new]')){b.disabled=!source.selectedBuild;b.onclick=()=>memo();}
 for(const b of $$('[data-edit]'))b.onclick=()=>memo(notes().find(x=>x.id===b.dataset.edit));
 for(const b of $$('[data-export]'))b.onclick=()=>{
  const x=notes().find(r=>r.id===b.dataset.export);saveFile('wind-'+x.id+'-v'+x.rev+'.json',{id:x.id,revision:x.rev,...JSON.parse(x.note)});
 };
}
async function launch(){
 if(activeGame||!source.selectedBuild||loading)return;
 loading=true;returnTarget=document.activeElement;
 try{
  const run=await request('/api/preview',{hash:source.selectedBuild.hash});
  if(run.hash!==source.selectedBuild.hash||run.id!==source.selectedBuild.id)throw Error(T.badBuild);
  const f=document.createElement('iframe');
  f.title=source.name+' '+run.id;f.sandbox='allow-scripts allow-same-origin';f.src=run.url;
  activeGame=run;$('#build').textContent=source.name+'　'+run.id;
  $('#player').hidden=false;$('.mast').inert=panel.inert=true;document.body.classList.add('playing');
  $('#notes').hidden=role!=='wind';host.replaceChildren(f);
  $('#notes').onclick=handle(async()=>{feed=await get('feed');memo(notes().find(x=>x.id===noteEditor));});
 }finally{loading=false;}
}
$('#closeGame').onclick=()=>{
 dialog(T.exitPlay,'<p>'+e(T.exitWarning)+'</p><div class="row"><button class="primary" data-close>'+e(T.resumePlay)+'</button><button id="stop">'+e(T.exitPlay)+'</button></div>');
 $('#stop').onclick=handle(async()=>{
  close();if(document.fullscreenElement)await document.exitFullscreen();
  $('#player').hidden=true;host.replaceChildren();activeGame=null;noteEditor=null;
  $('.mast').inert=panel.inert=false;document.body.classList.remove('playing');returnTarget?.focus();
 });
};
$('#fullGame').onclick=handle(async()=>document.fullscreenElement?document.exitFullscreen():$('#player').requestFullscreen());
pop.addEventListener('close',()=>{if(activeGame)$('iframe',host)?.focus();});
document.addEventListener('click',ev=>{if(ev.target.closest('[data-close]'))close();});
function go(next,p={}){
 report('');remember();history.pushState({step:1+(history.state?.step||0)},'',href(next,p));return render();
}
function bind(){
 if(reader){
  reader.filterBook();

 }
 if($('#text'))activateReader();
 if($('#lookup'))traceFilter();

 if($('#doc-filter'))catalogSearch(source.documents);
 if($('#reveal'))$('#reveal').onclick=handle(async()=>{await send('reveal',{});sessionStorage.setItem('wind:revealed','1');sessionStorage.setItem('wind:show','1');await render();});
 if($('#hideAnswers'))$('#hideAnswers').onclick=()=>{sessionStorage.removeItem('wind:show');go('overview');};
 if(role==='wind')wireNotes();
 if(role==='ideas')library.bind(tab);
 else deliveries.bind();
}
async function render(stay=false){
 const token=++version,state=history.state||{},p=args(),anchor=p.get('anchor'),y=stay?scrollY:state.top;
 tab=p.get('tab')||(role==='ideas'?'library':'overview');
 if(role==='ideas'&&!['library','doc','trace','ideas','topics','compare'].includes(tab))tab='library';panel.ariaBusy='true';
 try{
  if(role==='blade'&&p.has('motion'))sceneReturn=(await import('./animation-navigation.js')).returnScene(p);
  header();
  let html;
  if(role==='blade'&&['trace','library'].includes(tab)){
   const data=tab==='trace'?await get('trace'):null;
   html=reader.handbook(about.reader,data,p);
  }else if(role==='blade'&&tab==='assets'){
   assets=about.assets;html=reader.shelf(about.reader,assets,about.art);
  }else if(tab==='doc')html=await documentPage(p.get('id'),p.get('rev'),token);
  else if(tab==='trace'&&role!=='wind'){trace=await get('trace');html=traceHTML(trace,role==='blade');}
  else if(role==='ideas')html=await library.draw(tab);
  else if(tab==='briefs')html=role==='wind'&&!showDocs()?gate():deliveries.view();
  else if(tab==='library')html=documentCatalog();
  else if(tab==='notes'&&role==='wind'){feed=await get('feed');html=windNotes();}
  else html=role==='blade'?blade():wind();
  if(version!==token)return;
  panel.innerHTML=html;bind();
  $$('[data-filter]').forEach((x,n)=>{if(state.filters?.[n]){x.value=state.filters[n];x.dispatchEvent(new Event('input'));}});
  if($('#moreThoughts')&&state.shown>24)$('#moreThoughts').dispatchEvent(new CustomEvent('restore',{detail:state.shown}));
  if($('.topicsScroll')&&state.topicScroll!=null)$('.topicsScroll').scrollTop=state.topicScroll;
  if(role!=='ideas'&&state.expanded?.length)for(const b of $$('[data-full]'))if(state.expanded.includes(b.dataset.full))b.click();
  if($('.rail')&&state.rail!=null)$('.rail').scrollTop=state.rail;
  const search=state.find??p.get('match');
  addSpots();
  if(search&&$('#find')){$('#find').value=search;markMatch(search);
   if(y==null&&p.get('match')){findPos=-1;nextMatch();return;}
  }
  $$('.scrollTable').forEach((box,n)=>{box.scrollLeft=state.scroll?.[n]||0;});
  if(state.focus)$('[data-spot="'+state.focus+'"]')?.focus({preventScroll:true});
  if(anchor&&y==null)document.getElementById(anchor)?.scrollIntoView();else window.scrollTo(0,y||0);
 }catch(ex){
  if(version!==token)return;
  panel.innerHTML='<div class="gate"><h2>'+e(ex.message)+'</h2><div class="row"><button id="back">'+e(T.back)+'</button><button id="try">'+e(T.retry)+'</button></div></div>';
  $('#back').onclick=stepBack;$('#try').onclick=()=>render();
 }finally{if(token===version)panel.ariaBusy='false';}
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-route],[data-document],[data-play],[data-jump]');
 if(!b||ev.defaultPrevented||ev.ctrlKey||ev.shiftKey||ev.metaKey||ev.altKey)return;
 ev.preventDefault();
 if(b.hasAttribute('data-route')){
  const p=new URL(b.href).searchParams;const t=p.get('tab');p.delete('tab');go(t,Object.fromEntries(p));
 }else if(b.hasAttribute('data-play'))handle(launch)();
 else if(b.dataset.jump)document.getElementById(b.dataset.jump)?.scrollIntoView({block:'start'});
 else if(b.dataset.document)go('doc',{id:b.dataset.document,...b.dataset.rev?{rev:b.dataset.rev}:{},...b.dataset.anchor?{anchor:b.dataset.anchor}:{},...b.dataset.match?{match:b.dataset.match}:{}});
});
async function boot(){
 [about,source]=await Promise.all([get('about'),request('/api/project')]);role=about.role;
 if(about.facts){
  if(source.selectedBuild?.hash!==about.facts.current?.hash||source.selectedBuild?.id!==about.facts.current?.id){
    source.selectedBuild=null;about.art=null;about.facts.known=false;
  }
  $('#freshness').hidden=true;
 }
 document.body.dataset.role=role;
 if(role==='blade'){
  reader=await import('/pilot-reader.js');
  const R=about.reader;
  Object.assign(T,{launch:R.play,exitPlay:R.exit,fullscreen:R.full,refresh:R.refresh,close:R.close});
  for(const k of ['resumePlay','exitWarning','badBuild','restoreTip','retry','stateChanged','verifyAgain','updateFailed'])T[k]=R[k]??T[k];
  $('#closeGame').textContent=R.exit;$('#fullGame').ariaLabel=R.full;
 }
 if(role==='ideas'&&!library){
  for(const path of ['/pilot-notebook.css','/pilot-topics.css']){
   const style=document.createElement('link');style.rel='stylesheet';style.href=path;document.head.append(style);
  }
  const {ideas}=await import('/pilot-ideas.js');
  library=ideas({source:()=>source,nav,href,go,frame,dialog,close,docLink,report,error,handle,redraw:()=>render(true)});
 }
 await render();
}
let checking=false,lastPulse=0;
async function checkProgress(){
 if(document.hidden||checking||!about?.facts||Date.now()-lastPulse<750)return;
 lastPulse=Date.now();checking=true;
 let message='';
 try{
  const info=await get('pulse');
  if(info.serial!==about.facts.serial)message=T.stateChanged;
 }catch{message=T.updateFailed;}
 finally{checking=false;}
 $('#freshness').hidden=!message;
 $('#freshness span').textContent=message;$('#renew').textContent=T.verifyAgain;
}
$('#renew').onclick=()=>$('#refresh').click();
window.addEventListener('focus',checkProgress);document.addEventListener('visibilitychange',checkProgress);
window.addEventListener('pageshow',e=>{if(e.persisted)checkProgress();});
function pollBriefs(){
 if(!role||document.hidden)return;
 if(role==='ideas'){if(['compare','ideas','topics'].includes(tab))library?.refreshBriefs();}
 else deliveries.refresh();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)deliveries.hide();else pollBriefs();
});
window.addEventListener('pagehide',()=>deliveries.hide());
window.addEventListener('pageshow',event=>{if(event.persisted)pollBriefs();});
window.addEventListener('focus',pollBriefs);
// Only while viewing an exchange. The project page itself has no background sync loop.
setInterval(()=>{if((tab==='briefs'||role==='ideas'&&tab==='compare')&&!pop.open)pollBriefs();},4500);
history.scrollRestoration='manual';
window.addEventListener('popstate',()=>{close();render();});
window.addEventListener('pagehide',remember);
$('#refresh').onclick=handle(async()=>{remember();report('');await boot();});
boot().catch(ex=>{error(ex.message);panel.innerHTML='<div class="gate"><p>'+e(T.restoreTip)+'</p></div>';});
