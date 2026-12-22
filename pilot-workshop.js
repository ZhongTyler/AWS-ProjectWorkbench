import {$,$$,esc as e,ico as i,dateText,get,send,nid,saveFile} from './pilot-common.js';
import {L} from './pilot-language.js';
import {clip,ref,same,isText} from './pilot-topics.js';
import {art} from './pilot-art.js';
const defaults=['改变了什么','带来的好处','代价和限制','最该验证什么'];
const legacy=['收益','代价','限制','还要查什么？'];
const stem='p2-ideas-compare-';
const identity=x=>x.refs?.map(r=>r.id+'@'+r.rev).join('|');
const letter=n=>String.fromCharCode(65+n);
const stamp=t=>'<time>'+e(dateText(t))+'</time>';
export function workshop(ctx){
 const {handle,error,report,go,dialog,close,quick,assist,replace,read,store,assigned,redraw,shared}=ctx;
 let form={},chosen=[],fee='',extras=null;
 const known=new Set();
 const refs=()=>chosen.map(ref);
 const slotKey=()=> 'ideas:selection:'+identity({refs:refs()});
 function preserve(){
  form.refs=refs();
  store('ideas:columns',form);store(slotKey(),form);
 }
 function shortlist(){
  const starts=ctx.data.latestOnly;
  if(!starts.length){
   const from=ctx.seeds();
   if(from)return '<p class="bsLead">'+L.emptyTips+' 可以先摘出你想继续的部分。</p>'+from;
  }
  if(ctx.data.drafts.length||ctx.data.choices.length)return '';
  return '<section class="bsStarter">'+art('steps')+'<h2>'+L.emptyDesk+'</h2><p>'+L.emptyTips+'</p>'+
   (starts.length?'<button class="primary" data-select>'+i('plus')+L.pickNotes+'</button>':ctx.nav('ideas',L.record,'plus','class="primary"'))+'</section>';
 }
 function select(){
  const selection=new Map(chosen.map(x=>[x.id,x]));
  const pool=new Map([...chosen,...ctx.data.latestOnly].map(x=>[x.id,{...x,kind:'灵感库'}]));
  const external=[];
  for(const r of ctx.data.results.filter(x=>x.rev)){
   external.push({kind:'历史脑暴',title:r.title,text:[r.line,r.agreed,r.question].join('\n'),session:r.id,sessionHash:r.rev});
   if(r.linked&&r.via)external.push({kind:'项目实践',title:r.title,text:[r.later,r.via].filter(Boolean).join('\n'),session:r.id,sessionHash:r.rev});
  }
  external.push(...(ctx.data.materials||[]));
  for(const [n,r] of external.entries()){
   const id='mat'+n,topic=r.kind+' · '+r.title;
   const prior=ctx.data.latestOnly.find(x=>x.data.question===topic&&x.data.text===r.text);
   pool.set(id,{...r,id,topic,root:prior?.root||id,prior,data:{text:r.text},search:topic+' '+r.text});
  }
  const opts=xs=>xs.map(x=>'<option>'+e(x)+'</option>').join('');
  dialog(L.pickNotes,'<div class="matFilters"><label class="bsSearch">'+i('search')+'<input type="search" id="chooseFilter" placeholder="搜索标题、主题或正文" aria-label="查找灵感"></label><select id="matSource" aria-label="来源"><option value="">全部来源</option>'+opts([...new Set([...pool.values()].map(x=>x.kind))])+'</select><select id="matGroup" aria-label="主题"><option value="">全部主题</option>'+opts([...ctx.data.groups.keys()].filter(Boolean))+'</select><select id="matSort" aria-label="排序"><option value="">默认顺序</option><option value="title">标题排序</option></select></div><div class="matMeta"><label><input type="checkbox" id="matStars"> 已收藏</label><label><input type="checkbox" id="matPicked"> 只看已选</label><span id="matN"></span></div><div id="bsOptions"></div><div class="matMeta" id="matTray"></div><div class="bsEnd"><small>选中的外部材料会作为摘录存入灵感库。</small><button data-close>取消</button><button id="bsConfirmList" class="primary"></button></div>','bsPop');
  const f=$('#chooseFilter'),box=$('#bsOptions'),confirm=$('#bsConfirmList');
  let max=40;
  function refresh(){
   const kind=$('#matSource').value,group=$('#matGroup').value;
   const all=[...pool.values()].filter(x=>(!kind||kind===x.kind)&&(!group||group===x.topic)&&(!$('#matStars').checked||ctx.data.stars(x.session||x.root))&&(!$('#matPicked').checked||selection.has(x.id))&&isText(x.search,f.value.trim()));
   if($('#matSort').value)all.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
   $('#matN').textContent=all.length+' 条';
   box.innerHTML=all.slice(0,max).map(x=>'<label><input type="checkbox" data-select-id="'+e(x.id)+'" '+(selection.has(x.id)?'checked':'')+'><span><small>'+e(x.kind==='灵感库'?x.topic||L.unfiled:x.kind)+'</small><strong>'+e(x.info?.title||x.title)+'</strong>'+e(clip(x.data.text,450))+(x.url&&/^https:\/\/zhongtyler.cn\/gamehot\/items\/\w+$/.test(x.url)?'<a target="_blank" rel="noreferrer" href="'+e(x.url)+'">查看动态</a>':'')+'</span></label>').join('')+
    (!all.length?'<p>没有符合条件的材料</p>':all.length>max?'<button class="ref" data-next>再看一批</button>':'');
   for(const el of $$('[data-select-id]',box)){
    const x=pool.get(el.dataset.selectId);
    el.disabled=!el.checked&&(selection.size>=4||[...selection.values()].some(t=>x.root===t.root));
    el.onchange=()=>{if(el.checked)selection.set(x.id,x);else selection.delete(x.id);refresh();};
   }
   if($('[data-next]',box))$('[data-next]',box).onclick=()=>{max+=40;refresh();};
   $('#matTray').innerHTML=[...selection].map(([id,x])=>'<button class="ref" data-drop="'+e(id)+'">'+e(clip(x.info?.title||x.title,15))+' ×</button>').join('');
   for(const b of $$('[data-drop]'))b.onclick=()=>{selection.delete(b.dataset.drop);refresh()};
   confirm.textContent='选好 '+selection.size+' 条';confirm.disabled=!selection.size;
  }
  confirm.onclick=handle(async()=>{
   confirm.disabled=true;
   try{
    const picked=[];
    for(const x of [...selection.values()]){
     if(x.kind&&x.kind!=='灵感库'){
      if(!x.prior)x.prior=await send('idea',{text:x.data.text,question:clip(x.topic,160),session:x.session,sessionHash:x.sessionHash,origin:x.session?'extract':'note'});
      picked.push(x.prior);
     }else picked.push(x);
    }
    replace(picked);close();await go('compare');
   }finally{confirm.disabled=false;}
  });
  for(const el of $$('.matFilters input,.matFilters select,.matMeta input'))el.oninput=()=>{max=40;box.scrollTop=0;refresh();};
  refresh();f.focus();
 }

 function reset(src){
  form={angles:{},why:'',next:'',chosen:'',blend:'',lenses:defaults,...src};
  if(!src?.lenses&&src?.angles)form.lenses=legacy;
  form.angles=Object.fromEntries(chosen.map(x=>[x.id,form.angles?.[x.id]?.slice()||['','','','']]));
  fee='';extras=null;
 }
 function marked(text,anchor){
  const start=anchor?text.indexOf(anchor):-1;
  if(start<0)return e(text);
  return e(text.slice(0,start))+'<mark>'+e(anchor)+'</mark>'+e(text.slice(start+anchor.length));
 }
 function excerpt(x,n){
  const s=x.data.text,a=form.analysis?.anchors?.[n],start=a?s.indexOf(a):-1;
  const begin=start>=0?Math.max(0,start-30):0;
  const sample=(begin?'…':'')+clip(s.slice(begin),128);
  return '<p>'+marked(sample,a)+'</p>'+(s.length>128?'<details><summary>展开原话</summary><p>'+marked(s,a)+'</p></details>':'');
 }
 function materials(){
  return '<div class="bsCandidates" data-count="'+chosen.length+'">'+chosen.map((x,n)=>'<article class="bsCandidate"><div><span class="bsLetter">'+letter(n)+'</span><b>'+e(clip(form.analysis?.labels?.[n]||x.info?.title||x.topic||'',40))+'</b>'+
   '<button class="bsIcon" aria-label="移除想法 '+letter(n)+'" data-remove="'+e(x.id)+'">'+i('close',17)+'</button></div>'+
   excerpt(x,n)+
   (ctx.data.families.get(x.root)?.[0].id!==x.id?'<small>比较时的旧版</small>':'')+'</article>').join('')+'</div>';
 }
 function angles(v,items,editable=false){
  const has=!!items.some(x=>v.angles?.[x.id]?.some(y=>!!y));
  const labels=v.lenses||legacy;
  return '<div class="bsAngles">'+labels.map((l,j)=>'<div class="bsAngle"><h3>'+e(l)+'</h3><div>'+items.map((x,n)=>{
   const value=v.angles[x.id]?.[j]||'';
   return '<div class="bsAttr"><span class="bsLetter">'+letter(n)+'</span>'+(editable?'<textarea rows="2" aria-label="'+e(letter(n)+' '+l)+'" maxlength="400" name="angle'+n+j+'">'+e(value)+'</textarea>':'<p>'+e(value||(has?'未填写':'待分析'))+'</p>')+'</div>';
  }).join('')+'</div></div>').join('')+'</div>';
 }
 const edited=()=>chosen.some(x=>form.angles[x.id]?.some(t=>!!t));
 function suggestion(){
  const a=form.analysis,available=edited()||a;
  return '<div class="bsMainActions">'+
    (chosen.length>=2?'<button id="bsAnalyze" class="primary">'+i('spark',17)+(available?'重新比较':L.analyze)+'</button>':'')+
    '<button id="bsExplore" class="'+(chosen.length===1?'primary':'')+'">'+i('spark',16)+L.mine+'</button>'+
    (chosen.length>=2?'<button class="bsPlain" id="bsLenses">'+i('sliders',16)+L.lens+'</button>':'')+'</div>'+
    '<p class="bsSendHint">'+(chosen.length>=2?'比较时只发送选中的灵感和比较角度。':'')+'探索时，GPT 会读选中的灵感，拟出两个方向，再复核一次。</p>'+
    (available?'<section class="bsAnalysis">'+
     (a?'<span class="bsSup">'+i('spark',15)+(a.edited?'GPT 建议 · 已修改':L.assistBy)+'</span><h2>'+L.diff+'</h2><p>'+e(a.difference)+'</p>':'')+
     '<details class="bsCompact"><summary>逐项对照</summary>'+angles(form,chosen)+'</details>'+
     (a?'<h3>'+L.suggested+'</h3><p>'+e(a.combination)+'</p><h3>'+L.nextStep+'</h3><p>'+e(a.trial)+'</p>':'')+
     '<div class="bsInline"><button class="ref" id="bsEditAngles">'+i('note',15)+'修改分析</button>'+fee+'</div></section>':'')+
    (extras?extensions():'');
 }
 function extensions(){
  return '<section class="bsDirections"><div class="bsIndexTop"><h2>新方向</h2><span class="bsSup">'+L.assistBy+'</span></div>'+extras.value.directions.map((a,j)=>
   '<article><h3>'+e(a.name)+'</h3><p class="bsFollow">'+e(a.change)+'</p><p>'+e(a.moment)+'</p>'+
   '<p class="bsFork">'+e(a.fork)+'</p><details class="bsCompact"><summary>保留了什么，怎么验证</summary><h4>借用的部分</h4><p>'+e(a.kept)+'</p><h4>哪里可能行不通</h4><p>'+e(a.risk)+'</p><h4>试一轮</h4><p>'+e(a.trial)+'</p></details>'+
   '<button class="ref" data-keep="'+j+'">'+i('plus',16)+L.newDirection+'</button></article>').join('')+extras.fee+'</section>';
 }
 function choices(){
  const options=chosen.map((x,n)=>[x.id,'保留 '+letter(n)]).concat([['blend','各取一部分'],['later',L.later]]);
  return '<form id="decision" data-version="'+(form.expected||0)+'"><div class="bsIndexTop"><h2>我的判断</h2>'+(!edited()&&!form.analysis?'<button type="button" class="ref" id="bsEditAngles">'+i('note',16)+'手动对照</button>':'')+'</div>'+
   '<div class="bsOutcome" role="radiogroup" aria-label="我的判断">'+options.map(([id,label])=>'<label class="pair"><input type="radio" name="pick" value="'+e(id)+'" '+(form.chosen===id?'checked':'')+'>'+e(label)+'</label>').join('')+'</div>'+
   '<div id="bsVerdict" '+(form.chosen?'':'hidden')+'>'+
    '<label id="bsBlend" '+(form.chosen==='blend'?'':'hidden')+'>'+e(L.blend)+'<textarea name="blend" rows="3" maxlength="2000" placeholder="哪些部分可以放在一起？">'+e(form.blend)+'</textarea></label>'+
    '<label>'+L.why+'<textarea name="why" rows="2" maxlength="2000" placeholder="用一句话记下这次判断">'+e(form.why)+'</textarea></label>'+
    '<label>'+L.test+'<textarea name="next" rows="2" maxlength="500" placeholder="选填">'+e(form.next)+'</textarea></label></div>'+
   '<div class="bsSaveRow"><button type="button" class="bsPlain" id="bsDraft">'+i('bookmark',17)+L.draft+'</button><button type="submit" class="primary" '+(form.chosen?'':'hidden')+'>'+L.choose+'</button></div></form>';
 }
 const humanTitle=(x)=>x.data.chosen==='later'?L.later:x.data.chosen==='blend'?'组合 · '+clip(x.data.blend,35):'保留 · '+clip(assigned(x.data.chosen)?.label,35);
 function history(){
  const {drafts,choices:answers}=ctx.data;
  if(!answers.length&&!drafts.length)return '';
  const picked=ctx.at().get('answer')||ctx.at().get('saved');
  const ordered=[...answers].sort((a,b)=>Number(picked===b.id)-Number(picked===a.id));
  return '<div class="bsSaved">'+(!drafts.length?'':'<h2>'+L.drafts+'</h2><div class="bsDrafts">'+drafts.map(x=>'<button data-restore="'+e(x.id)+'"><b>'+e(clip(assigned(x.refs[0].id)?.label,35))+' 等 '+x.refs.length+' 条</b>'+stamp(x.data.at)+i('chev',14)+'</button>').join('')+'</div>')+
   (!answers.length?'':'<h2>'+L.result+'</h2>'+ordered.map(x=>answer(x,x.id===picked)).join(''))+'</div>';
 }
 function answer(x,active){
  const v=x.data,rows=x.refs.map(r=>assigned(r.id)).filter(Boolean);

  return '<details class="bsSavedChoice" data-saved="'+e(x.id)+'" '+(active?'open':'')+'><summary><span>'+e(clip(humanTitle(x),64))+'</span>'+stamp(v.at)+'<small class="bsReceipts" data-status-for="'+e(x.id)+'" data-rev="'+x.rev+'" hidden></small></summary>'+
   '<div class="bsAnswerBody">'+(v.blend&&v.chosen==='blend'?'<h3>组合想法</h3><p>'+e(v.blend)+'</p>':'')+
   '<h3>'+L.why+'</h3><p>'+e(v.why)+'</p>'+
   (v.next?'<h3>'+L.test+'</h3><p>'+e(v.next)+'</p>':'')+
   (v.project&&v.project!=='未指定'?'<small>当时的项目备注 · '+e(v.project)+'</small>':'')+
   (v.previous?'<button class="ref" data-prior="'+e(v.previous.id)+'">上一次取舍'+i('chev',15)+'</button>':'')+
   '<details class="bsCompact"><summary>当时比较的 '+x.refs.length+' 条灵感</summary>'+
    rows.map((r,n)=>'<section><h4>'+letter(n)+' · '+e(r.topic||L.unfiled)+'</h4><p>'+marked(r.data.text,v.analysis?.anchors?.[n])+'</p>'+(r.data.source?ctx.docLink('session:'+r.data.source.id,'原始讨论','data-rev="'+e(r.data.source.hash)+'"'):'')+'</section>').join('')+
    (v.analysis?'<h4>'+(v.analysis.edited?'GPT 建议 · 已修改':L.assistBy)+' · '+L.diff+'</h4><p>'+e(v.analysis.difference)+'</p><h4>'+L.suggested+'</h4><p>'+e(v.analysis.combination)+'</p><h4>'+L.nextStep+'</h4><p>'+e(v.analysis.trial)+'</p>':'')+
    (rows.some(r=>v.angles?.[r.id]?.some(Boolean))?angles(v,rows):'')+'</details>'+
    (v.chosen==='later'?'':'<div class="bsReach"><h3>项目答复</h3><div data-reach="'+e(x.id)+'" data-rev="'+x.rev+'"></div></div>')+
    '<div class="bsInline"><button class="ref" data-revisit="'+e(x.id)+'">'+L.continue+'</button><button class="bsPlain" data-dl="'+e(x.id)+'">'+i('download',16)+L.export+'</button></div></div></details>';
 }
 function download(x){
  const v=x.data,lines=['# '+humanTitle(x),'这是我在脑暴时的取舍。项目是否采用，以项目正式决定为准。',v.at,v.blend&&v.chosen==='blend'?v.blend:'',L.why,v.why,L.test,v.next||'—'];
  if(v.analysis)lines.push('## '+(v.analysis.edited?'GPT 建议 · 已修改':L.assistBy),L.diff,v.analysis.difference,L.suggested,v.analysis.combination,L.nextStep,v.analysis.trial);
  if(v.project&&v.project!=='未指定')lines.push('当时的项目备注',v.project);
  x.refs.forEach(({id},n)=>{
   const r=assigned(id);if(!r)return;
   const s=r.data.source;lines.push('## '+letter(n)+'　'+(r.data.question||L.unfiled),r.data.text,id,s?[s.title,s.id,s.hash].join(' · '):'独立灵感');
   if(v.analysis?.anchors?.[n])lines.push('原话摘录　'+v.analysis.anchors[n]);
   (v.lenses||legacy).forEach((label,t)=>{if(v.angles?.[id]?.[t])lines.push(label+'　'+v.angles[id][t]);});
  });
  saveFile('ideas-'+x.id.slice(-8)+'.md',lines.join('\n\n'));
 }

 function editAngles(){
  const overview=form.analysis?[['difference',L.diff],['combination',L.suggested],['trial',L.nextStep]].map(([k,title])=>'<label>'+e(title)+'<textarea name="'+k+'" rows="2" maxlength="1200">'+e(form.analysis[k])+'</textarea></label>').join(''):'';
  dialog('逐项对照','<form id="bsAngleEditor">'+overview+angles(form,chosen,true)+'<div class="bsEnd"><button class="primary">保存对照</button></div></form>','bsPop bsWide');
  const f=$('#bsAngleEditor');
  f.onsubmit=ev=>{
   ev.preventDefault();
   for(const [n,x]of chosen.entries())form.angles[x.id]=form.lenses.map((_,j)=>f.elements['angle'+n+j].value);
   if(form.analysis){
    const trial=form.analysis.trial;
    for(const k of ['difference','combination','trial'])form.analysis[k]=f.elements[k].value;
    if(form.next===trial)form.next=form.analysis.trial.slice(0,500);
    form.analysis.edited=true;
   }
   form.userEdited=true;preserve();close();refresh();
   const a=$('.bsAnalysis details');if(a)a.open=true;
  };
 }
 function lenses(){
  dialog(L.lens,'<form id="bsEditLenses">'+form.lenses.map((k,n)=>'<label>角度 '+(n+1)+'<input name="lens" maxlength="32" value="'+e(k)+'" required></label>').join('')+
   '<div class="bsEnd"><button type="button" data-default>恢复默认</button><button class="primary">保存角度</button></div></form>','bsPop');
  const f=$('#bsEditLenses');
  $('[data-default]',f).onclick=()=>$$('input',f).forEach((x,j)=>x.value=defaults[j]);
  f.onsubmit=ev=>{
   ev.preventDefault();
   const next=$$('input',f).map(x=>x.value.trim());
   if(next.some(x=>!x)||new Set(next).size<4)return error('请填写四个不同的角度。');
   if(next.some((x,j)=>x!==form.lenses[j])&&edited()){
    const helper=$('.bsHint',f);
    if(!helper){
     const msg=document.createElement('p');msg.className='bsHint';msg.textContent='改动角度会收起旧分析并清空相应栏位。可先保存当前草稿。';
     $('.bsEnd',f).before(msg);$('.primary',f).textContent='确认修改角度';return;
    }
    for(const x of chosen)form.angles[x.id]=next.map((k,j)=>k===form.lenses[j]?form.angles[x.id][j]:'');
    delete form.analysis;fee='';
   }
   form.lenses=next;preserve();close();refresh();
  };
 }
 function restore(row,asDraft){
  const items=row.refs.map(y=>assigned(y.id));
  if(items.some((x,j)=>!x||x.rev!==row.refs[j].rev))return error('缺少当时的记录，已保留原来的比较。');
  const next={...row.data,refs:row.refs,...(asDraft?{slot:row.id.slice(stem.length),expected:row.rev}:{previous:ref(row)})};
  const apply=()=>{replace(items);store('ideas:columns',next);store('ideas:selection:'+identity(next),next);close();go('compare');};
  if(same(form.refs,row.refs)&&[form.next,form.why,form.blend,edited()].some(Boolean)&&['why','blend','next','chosen','angles','lenses'].some(k=>JSON.stringify(form[k]||'')!==JSON.stringify(next[k]||''))){
   dialog('打开已存版本','<p>要替换当前比较中的输入吗？也可以先把当前内容存为草稿。</p><div class="bsEnd"><button data-close>返回</button><button class="primary" id="bsUseSaved">打开</button></div>','bsPop');
   $('#bsUseSaved').onclick=apply;
  }else apply();
 }
 async function save(draft,copy=false){
  if(!draft&&(!form.chosen||!form.why.trim()||form.chosen==='blend'&&!form.blend?.trim()))return error('请写下判断理由，组合时也要写清要保留的部分。');
  const slot=copy||!form.slot?(draft?{slot:nid(),expected:0}:{}):{slot:form.slot,expected:form.expected};
  const {chosen:pick,angles,lenses,previous,why,next,project,blend,analysis}=form;
  const first=chosen[0].topic;
  const payload={refs:refs(),...slot,chosen:pick,angles,lenses,why,next,project,previous,blend,analysis,topic:chosen.every(x=>x.topic===first)?first:''};
  const buttons=$$('#decision button');for(const b of buttons)b.disabled=true;
  const snapshot=JSON.stringify(form);
  try{
   const result=await send(draft?'save-compare':'choice',payload);
   if(draft){
    if(!$('#decision')||snapshot!==JSON.stringify(form)){report('已保存提交时的版本。');return;}
    Object.assign(form,slot,{expected:result.rev});preserve();close();await redraw();report(L.savedCopy);
   }else{
    if(snapshot!==JSON.stringify(form)||!$('#decision')){report('已记下提交时的取舍。');return;}
    store(slotKey());store('ideas:columns');replace([]);await go('compare',{answer:result.id});report('已记下取舍');
   }
  }catch(err){
   if(!copy&&slot.expected>0&&/草稿/.test(err.message)){
    const newest=await get('feed').then(x=>x.items.find(y=>y.id===stem+slot.slot),()=>null);
    const data=newest&&JSON.parse(newest.note),hasVersion=!!(data&&!data.closed&&same(newest.refs,payload.refs));
    dialog('草稿已更新','<p>'+e(L.changedCopy)+'</p>'+
     (hasVersion?'<blockquote>已存版本　'+e(data.why||data.next||'还没有填写理由')+'</blockquote>':'')+
     '<div class="bsEnd"><button data-close>返回</button>'+(hasVersion?'<button id="useRecent">查看已存版本</button>':'')+
      '<button class="primary" id="bsSaveCopy">另存为新草稿</button></div>','bsPop');
    if(hasVersion)$('#useRecent').onclick=()=>{
     if(!window.confirm('放弃当前输入，载入已存版本？'))return;
     reset({...data,refs:newest.refs,expected:newest.rev,slot:slot.slot});preserve();close();redraw();
    };
    $('#bsSaveCopy').onclick=handle(()=>save(true,true));return;
   }throw err;
  }finally{for(const b of buttons)b.disabled=false;}
 }
 function bindForm(){
  const f=$('#decision');if(!f)return;
  const changed=()=>{
   const d=Object.fromEntries(new FormData(f));
   Object.assign(form,{chosen:d.pick||'',why:d.why||'',next:d.next||'',blend:d.blend||''});
   $('#bsVerdict').hidden=!form.chosen;$('#bsBlend').hidden=form.chosen!=='blend';
   $('[type=submit]',f).hidden=!form.chosen;
   if(form.chosen==='blend'&&!form.blend&&form.analysis?.combination&&!known.has('blend')){
    f.elements.blend.value=form.blend=form.analysis.combination;known.add('blend');
   }
   preserve();
  };
  f.oninput=changed;
  const submit=handle(()=>save(false));
  f.onsubmit=ev=>{ev.preventDefault();changed();submit();};
  $('#bsDraft').onclick=handle(()=>save(true));
  $('#bsLenses').onclick=lenses;
  $('#bsEditAngles').onclick=editAngles;
 }
 function refresh(){
  const section=$('#bsWork');if(!section||!chosen.length)return;
  section.innerHTML=materials()+suggestion()+(chosen.length>1?choices():'');
  for(const b of $$('[data-remove]',section))b.onclick=()=>{ctx.pick(assigned(b.dataset.remove),false);go('compare');};
  bindForm();
  const btn=$('#bsAnalyze'),explore=$('#bsExplore');
  const work=async(action)=>{
   const controls=$$('#bsWork .bsMainActions button,#bsEditAngles,#bsWork [data-remove],.bsHeadline [data-select]');
   if(controls.some(x=>x.ariaBusy==='true'))return;
   for(const x of controls)if(x!==action.button)x.disabled=true;
   try{await action.run();}finally{for(const x of controls)if(x.isConnected)x.disabled=false;}
  };
  const prepare=async()=>{
   const batch=chosen.map(x=>x.data.text),snapshot=JSON.stringify([form.lenses,form.angles]);
   await assist.ask(btn,{task:'compare',lines:batch,lenses:form.lenses},(v,cost)=>{
    if(snapshot!==JSON.stringify([form.lenses,form.angles]))return error('角度已变化，旧分析没有覆盖你的输入。');
    form.angles=Object.fromEntries(v.entries.map((t,j)=>[chosen[j].id,t.points]));
    form.analysis={difference:v.difference,combination:v.combination,trial:v.trial,labels:v.entries.map(x=>x.label),anchors:v.entries.map(x=>x.anchor)};
    if(!form.next)form.next=v.trial.slice(0,500);
    form.userEdited=false;fee=cost;preserve();refresh();
    $('.bsAnalysis')?.scrollIntoView({block:'nearest'});
   });
  };
  if(btn)btn.onclick=handle(async()=>{
   if(edited()||form.analysis){
    dialog('重新比较','<p>这次会替换逐项分析，保留你的判断和试法。</p><div class="bsEnd"><button data-close>返回</button><button id="bsRecompare" class="primary">请 GPT 重新比较</button></div>','bsPop');
    $('#bsRecompare').onclick=handle(async()=>{close();await work({button:btn,run:prepare});});
   }else await work({button:btn,run:prepare});
  });
  explore.onclick=handle(()=>work({button:explore,run:()=>assist.ask(explore,{task:'explore',lines:chosen.map(x=>x.data.text)},(value,fee)=>{
   extras={value,fee};store(slotKey()+':proposals',extras);refresh();$('.bsDirections')?.scrollIntoView({block:'start'});
  })}));
  for(const b of $$('[data-keep]'))b.onclick=()=>{
   const a=extras.value.directions[+b.dataset.keep];
   quick({text:[a.name,a.change,a.moment,a.fork].join('\n').slice(0,4000),rationale:{kept:a.kept,risk:a.risk,trial:a.trial},origin:'extension',origins:refs(),direction:+b.dataset.keep,question:chosen[0]?.topic||''});
  };
 }
 function draw(){
  chosen=ctx.list();known.clear();
  const saved=read('ideas:columns');
  const current=same(saved.refs,refs())?saved:read(slotKey(),null);
  reset(same(current?.refs,refs())?current:null);
  form.refs=refs();
  const mine=read(slotKey()+':proposals',null);
  if(chosen.length&&mine)extras=mine;
  if(form.chosen==='blend'&&form.blend)known.add('blend');
  return '<section class="bsWorkshop"><div class="bsHeadline"><h1>'+L.compare+'</h1>'+
   (chosen.length||ctx.data.drafts.length||ctx.data.choices.length||!ctx.data.latestOnly.length?'<button class="bsPlain" data-select>'+i('plus',16)+L.pickNotes+'</button>':'')+'</div>'+
   '<div id="bsWork">'+(!chosen.length?shortlist():'')+'</div>'+history()+'</section>';
 }
 function bind(){
  ctx.bindSeeds();
  for(const b of $$('[data-select]'))b.onclick=select;
  refresh();
  for(const b of $$('[data-restore]'))b.onclick=()=>restore(ctx.data.drafts.find(x=>x.id===b.dataset.restore),true);
  for(const b of $$('[data-revisit]'))b.onclick=()=>restore(ctx.data.choices.find(x=>x.id===b.dataset.revisit),false);
  for(const b of $$('[data-dl]'))b.onclick=()=>download(ctx.data.choices.find(x=>x.id===b.dataset.dl));
  for(const b of $$('[data-prior]'))b.onclick=()=>go('compare',{answer:b.dataset.prior});
  const active=$('.bsSavedChoice[open]');
  if(active)requestAnimationFrame(()=>active.scrollIntoView({block:'start'}));
  shared.refresh();
 }
 return {draw,bind};
}
