import {$,$$,esc as e,ico as i,T,request} from './pilot-common.js';

export function reviewUrl(about){
 const m=about?.facts?.motion;
 if(!m)return '/review?variant=lab';
 const params={asset:m.asset,type:m.type,v:m.binding,...(m.preset?{preset:m.preset}:{})};
 if(m.binding===about.hammer&&m.preset==='third-single')Object.assign(params,{at:118/120,view:'side',rate:.5});
 return '/review?'+new URLSearchParams(params);
}
export function progressStrip({about,docLink,docMeta}){
 const {gates,next,phase,motion:m,rev}=about.facts;
 const original=(title,q)=>docLink('project-state',title,'data-rev="'+e(rev)+'" data-match="'+e(q)+'"');
 const milestones=gates.map(g=>{
  const title=g.gate==='G01'&&g.status==='accepted'?T.baseline:
    g.gate==='G02-A'&&g.status==='accepted-with-requested-fix'?T.stageFix:
    g.status==='accepted'?T.baselinePass:g.status==='accepted-with-requested-fix'?T.stageFix:T.phaseUnknown;
  return {code:g.gate,label:title,value:g.build+(g.fixed?' → '+g.fixed:''),target:g.build,icon:title!==T.phaseUnknown?'check':''};
 });
 if(next)milestones.push({code:next,label:phase==='awaiting-user-review'&&m?.accepted===false&&m.binding===about.hammer?T.hammerNow:
   phase==='awaiting-user-review'?T.stagePending:phase==='in-progress'?T.stageActive:T.phaseUnknown,
   value:m?.version?T.nowDraft+' '+m.version:'',target:'next_slice',icon:'dot',style:'current'});
 if(about.match&&docMeta('design'))milestones.push({code:'V1',label:T.future,value:'',style:'future'});
 const nodes=milestones.map(g=>'<li class="'+(g.style||'')+'"><button data-document="'+(g.target?'project-state':'design')+'"'+
   (g.target?' data-rev="'+e(rev)+'" data-match="'+e(g.target)+'"':'')+'><span class="stageDot">'+(g.icon?i(g.icon,16):'')+'</span><small>'+e(g.code)+
   '</small><strong>'+e(g.label)+'</strong><span class="extraStage">'+e(g.value)+'</span></button></li>').join('');
 return '<section class="strip"><div class="row apart"><h2>'+e(T.process)+'</h2>'+original(T.whereFrom,'acceptance_history')+'</div>'+
  (nodes?'<ol class="stages">'+nodes+'</ol>':'<p>'+e(T.phaseUnknown)+'</p>')+
  (m?.mismatch?.length?'<div class="divergence"><b>'+e(T.disagree)+'</b><span>'+e(T.nowDraft)+' '+e(m.version)+'　·　'+e(T.lagged)+' '+e(m.mismatch.join(' / '))+
    '</span>'+original(T.releaseInspect,'third '+m.mismatch[0])+'</div>':'')+'</section>';
}
export function decisionIndex(data,project,docLink){
 if(!data.decisions?.length)return '';
 return '<section class="pdec"><h2>'+e(T.sectionNow)+' <small>'+data.decisions.length+'</small></h2>'+
  data.decisions.map(d=>'<details class="currentRule" data-rule="'+e(d.id)+'"><summary><b>'+e(d.id)+'</b><span>'+e(d.scope)+'</span></summary><div>'+
   '<p>'+e(d.basis.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1'))+'</p><div class="row">'+
   (project?docLink('decisions',T.goBasis,'data-match="'+e(d.id)+'" data-rev="'+e(data.rev.decisions)+'"'):'')+
   (d.receipts??(d.receipt?[d.receipt]:[])).map(id=>'<button class="ref" data-pair="'+e(id)+'">'+e(T.lookBack)+' '+e(id)+'</button>').join('')+
   '</div></div></details>').join('')+'</section>';
}
export function bindIndex(data){
 for(const btn of $$('[data-pair]'))btn.onclick=()=>{
  const q=$('#lookup');q.value='';q.dispatchEvent(new Event('input'));
  const to=$$('[data-dec]').find(b=>b.dataset.dec===btn.dataset.pair);
  if(to){to.click();to.scrollIntoView({block:'center'});to.focus({preventScroll:true});}
 };
}
const short=(s,n)=>s.length>n?s.slice(0,n)+'…':s;
function tree(value,k,depth,counter){
 if(++counter.nodes>1500||depth>14)throw Error();
 if(value===null||typeof value!=='object')return '<div class="leaf"><dt>'+e(k)+'</dt><dd>'+e(value===null?'null':value)+'</dd></div>';
 const entries=Object.entries(value);
 return '<details class="branch"'+(depth<1?' open':'')+'><summary>'+e(k)+' <small>'+entries.length+'</small></summary><dl>'+
  entries.map(([key,v])=>tree(v,Array.isArray(value)?'['+key+']':key,depth+1,counter)).join('')+'</dl></details>';
}
export function renderJSON(rec){
 const raw='<pre>'+e(rec.note)+'</pre>';
 try{
  const value=JSON.parse(rec.note),n={nodes:0};
  if(!value||typeof value!=='object')return raw;
  const roots=Object.entries(value).map(([key,val],idx)=>'<section><h2 id="item-'+idx+'">'+e(key)+'</h2><dl>'+
   (val&&typeof val==='object'?Object.entries(val).map(([k,v])=>tree(v,k,0,n)).join(''):tree(val,'',0,n))+'</dl></section>').join('');
  return '<div class="jsonTools"><button id="sourceToggle" aria-pressed="false">'+e(T.rawSource)+'</button>'+
   '<button id="openTree">'+e(T.expandAll)+'</button><button id="shutTree">'+e(T.collapseAll)+'</button></div>'+
    '<div id="nativeTree">'+roots+'</div><div id="nativeRaw" hidden></div>';
 }catch{return raw;}
}
export function setupJSON(rec,onRead){
 const raw=$('#nativeRaw'),tree=$('#nativeTree');
 if(!raw||!rec)return;
 $('#sourceToggle').onclick=()=>{
  const wasRaw=!raw.hidden;
  raw.hidden=wasRaw;tree.hidden=!wasRaw;$('#outline').hidden=!wasRaw;
  raw.innerHTML=wasRaw?'':'<pre>'+e(rec.note)+'</pre>';
  $('#sourceToggle').setAttribute('aria-pressed',String(!wasRaw));
  $('#sourceToggle').textContent=wasRaw?T.rawSource:T.docTree;
  $('#openTree').hidden=$('#shutTree').hidden=!wasRaw;
  history.replaceState({...history.state,raw:!wasRaw},'');onRead();
 };
 $('#openTree').onclick=()=>$$('details.branch').forEach(x=>x.open=true);
 $('#shutTree').onclick=()=>$$('details.branch').forEach(x=>x.open=false);
 if(history.state?.raw)$('#sourceToggle').click();
}

// Search only registered, revision-bound documents. Never carry answers out of the gated screen.
export function catalogSearch(docs){
 const input=$('#doc-filter'),results=$('#fulltext');
 if(!input||!results)return;
 const buttons=$$('.indexGrid .file'),groups=$$('.indexGrid .group');
 const restore=()=>{
  for(const b of buttons)b.hidden=!b.textContent.toLocaleLowerCase().includes(input.value.trim().toLocaleLowerCase());
  for(const g of groups)g.hidden=!$('.file:not([hidden])',g);
  $('#none').hidden=!!buttons.find(b=>!b.hidden);
 };
 let ticket=0,wait;
 const refresh=()=>{
  const q=input.value.trim(),needle=q.toLocaleLowerCase(),seq=++ticket;
  clearTimeout(wait);results.replaceChildren();restore();
  if(!needle){results.ariaBusy='false';return;}
  $('#none').hidden=true;results.textContent=T.readPending;
  const valid=()=>seq===ticket&&input.isConnected;
  const run=async()=>{
   const pending=buttons.filter(b=>b.hidden).map(b=>docs.find(d=>d.id===b.dataset.document)).filter(Boolean);
   const found=new Map();let dropped=0;
   async function work(){
    while(pending.length&&valid()){
     const d=pending.shift();
     try{
      const rec=await request('/api/record?'+new URLSearchParams({id:d.id,rev:d.rev}));
      if(!valid())return;
      const at=rec.note.toLocaleLowerCase().indexOf(needle);
      if(at>=0)found.set(d.id,{d,s:short(rec.note.slice(Math.max(0,at-32),at+105).replace(/\s+/g,' '),112)});
     }catch{dropped++;}
    }
   }
   await Promise.all([work(),work(),work()]);if(!valid())return;
   $('#none').hidden=found.size>0||!!buttons.find(b=>!b.hidden);
   results.innerHTML=(found.size?'<h2>'+e(T.hitMore)+' <small>'+found.size+'</small></h2>':'')+
     docs.filter(d=>found.has(d.id)).map(d=>'<button data-document="'+e(d.id)+'" data-rev="'+e(d.rev)+'" data-match="'+e(q)+'"><strong>'+e(d.title)+'</strong><span>'+e(found.get(d.id).s)+'</span></button>').join('')+
     (dropped?'<p class="warn">'+e(T.fileChanged)+'</p>':'');
   results.ariaBusy='false';
  };
  results.ariaBusy='true';wait=setTimeout(run,200);
 };
 input.oninput=refresh;
}
