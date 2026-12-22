import {$,$$,esc as e,ico as i,get,send} from './pilot-common.js';
import {L} from './pilot-language.js';
import {clip,searchSamples} from './pilot-topics.js';
const reason={
 offline:'本机暂未连接 GPT。搜索、记录和手动比较仍可用。',limit:'可用预算不足。可在「用量与预算」里查看或调整。',paused:'GPT 已暂停。可在「用量与预算」里恢复。',
 restricted:'内容过长或可能含密钥、个人路径。请只选需要分析的文字。',ledger:'暂时读不到用量，已暂停调用。',busy:'还有请求正在处理，稍后再试。',transport:'未收到完整回复，暂时预留了这次费用。',request:'这次提交的内容无法处理。请缩短文字再试。',model:'本机配置的模型暂时不可用。',conflict:'同一次提交的内容已变化，请核对后再操作。',unknown:'请求结果还不明确，费用暂时预留。',credentials:'密钥不可用，请从本机设置重新配置。',
 quota:'OpenAI 账户额度不足。',changed:'预算刚被修改，请重新打开查看。',pending:'相同请求正在处理。',rate:'请求太频繁，请稍后再试。',denied:'当前账户无法调用这项服务。',
 invalid:'没能读出完整结果。你的原文已保留。',already:'这次请求已记录，请先核对结果。',timeout:'没有收到完整回复，暂时预留了这次费用。',exhausted:'本机预算已用完。',disabled:'当前设置不允许发送文字。'
};
const amount=x=>'$'+Number(x||0).toFixed(2);
const cost=x=>'$'+Number(x||0).toFixed(8).replace(/0{1,6}$/,'');
const receipt=r=>'<small class="bsReceipt">'+(r.cache?'复用上次结果，本次未计费':'本次估算 '+cost(r.usd))+'</small>';
const explain=x=>reason[x]||'这次没有拿到结果，请稍后再试。';
export function companion(ctx){
 const {dialog,close,handle,report}=ctx;
 let status={mode:'offline'};
 async function load(){
  try{status=await get('idea-status');}catch{status={mode:'offline'};}
  const btn=$('#bsBudget');
  if(btn){
   btn.title=L.meter+(status.budget!=null?' · '+L.balance+' '+cost(status.available):'');
   btn.classList.toggle('isPaused',['paused','exhausted'].includes(status.mode));
  }
  return status;
 }
 async function budget(){
  const s=await load();
  if(s.budget==null){dialog(L.meter,'<p>'+e(explain(s.mode))+'</p>');return;}
  const area=s.budget?100*Math.min(1,(s.spent+s.reserved)/s.budget):0;
  const taskNames={organize:'整理灵感',search:'按意思查找',related:'找相关灵感',compare:'比较想法',explore:'探索新方向',explain:'追问讨论'};
  const detail=(s.byTask||[]).map(x=>'<tr><th scope="row">'+e(taskNames[x.task]||'其他')+'</th><td>'+e(x.calls)+'</td><td>'+e(cost(x.usd))+'</td></tr>').join('');
  const pending=(s.byTask||[]).reduce((n,x)=>n+x.awaiting,0);
  dialog(L.meter,'<div class="bsBudget"><div class="bsMeter"><div><span>'+e(L.balance)+'</span><strong>'+amount(Math.floor(s.available*100)/100)+'</strong></div><small>'+(s.mode!=='ready'?e(explain(s.mode)):'上限 '+amount(s.budget))+'</small></div>'+
   '<div class="bsMeterBar"><span style="width:'+area+'%"></span></div>'+
   '<dl><div><dt>'+e(L.spent)+'</dt><dd>'+'$'+s.spent.toFixed(4)+'</dd></div><div><dt>'+e(L.reserved)+'</dt><dd>'+'$'+s.reserved.toFixed(4)+'</dd></div></dl>'+
   '<form id="changeLimit"><label for="bsLimit">'+e(L.amount)+'</label><div class="bsInline"><input id="bsLimit" name="amount" type="number" min="0" step="0.01" max="'+s.ceiling+'" value="'+s.budget+'" required><button class="primary">'+e(L.saveLimit)+'</button></div></form>'+
   '<p>'+(s.period?'本期 '+e(s.period.map(t=>new Date(t).toLocaleDateString('zh-CN')).join(' 至 '))+' 零点。':'')+e(L.budgetIntro)+' 当前上限为 '+amount(s.ceiling)+'。如需提高上限，请打开本机的预算设置窗口。</p><details><summary>用量明细与发送范围</summary><dl><div><dt>请求成功 / 发起</dt><dd>'+s.success+' / '+s.calls+'</dd></div><div><dt>累计缓存命中</dt><dd>'+s.hits+'</dd></div><div><dt>输入词元</dt><dd>'+s.input+'</dd></div><div><dt>输出词元</dt><dd>'+s.output+'</dd></div></dl>'+(detail?'<table class="bsUsage"><thead><tr><th>用途</th><th>请求数</th><th>估算费用</th></tr></thead><tbody>'+detail+'</tbody></table>':'')+(pending?'<p>有 '+pending+' 次请求还没收到确切用量。</p>':'')+'<p>'+e(L.notBilled)+'</p><p>'+e(L.apiHint)+' GPT 处理你指定的文字，按意思查找会发送你选中的摘要。探索新方向时会对生成的两条建议再核对一次。相同内容优先复用本机缓存，结果可复用 30 天。</p></details></div>','bsPop');
  const f=$('#changeLimit');
  f.onsubmit=ev=>{
   ev.preventDefault();
   const m=f.elements.amount.valueAsNumber;
   if(!Number.isFinite(m)||m<0||m>s.ceiling||!f.reportValidity())return;
   const btn=$('button',f);btn.disabled=true;
   handle(async()=>{
    try{
     const result=await send('idea-budget',{amount:m,expected:s.rev});
     if(result.error)throw Error(explain(result.error));
     await load();if(!f.isConnected||!$('#pop').open)return;
     close();report(m?'预算已调至 '+amount(m):'已暂停新的 GPT 请求');
    }finally{btn.disabled=false;}
   })();
  };
 }
 async function ask(button,payload,done){
  if(!button||button.disabled)return;
  const html=button.innerHTML;
  const progress={compare:'正在比较…',explore:'正在推演两种选择…',explain:'正在读这段讨论…',search:'正在查找…',related:'正在找相关灵感…'};
  button.disabled=true;button.ariaBusy='true';button.innerHTML='<span class="bsSpin"></span>'+e(progress[payload.task]||'正在整理…');
  try{
   const r=await send('idea-assist',payload);
   if(!button.isConnected||button.closest('dialog:not([open])'))return;
   if(r.error)throw Error(explain(r.error)+(r.usd>0?' 本次已用约 '+cost(r.usd)+'。':''));
   await done(r.value,receipt(r));
  }finally{
   button.innerHTML=html;button.disabled=false;button.ariaBusy='false';load();
  }
 }
 function query(text,title){
  dialog(L.question,'<form id="bsExplain"><details><summary>本次发送的段落</summary><blockquote>'+e(text)+'</blockquote></details><label>关于「'+e(clip(title,40))+'」<textarea maxlength="480" placeholder="例如，能用一个具体局面解释吗？" rows="3" required></textarea></label><div class="bsEnd"><button class="primary">'+i('spark')+'发送给 GPT</button></div><div aria-live="polite" id="bsReply"></div></form>','bsPop');
  const f=$('#bsExplain'),btn=$('button',f),input=$('textarea',f);
  input.focus();
  f.onsubmit=ev=>{
   ev.preventDefault();const question=input.value.trim();if(!question)return;
   $('#fault').hidden=true;input.readOnly=true;$('#bsReply').replaceChildren();
   handle(async()=>{try{await ask(btn,{task:'explain',lines:[text],question},(a,cost)=>{
    $('#bsReply').innerHTML='<div class="bsSuggestion"><b>'+e(L.assistBy)+'</b><p>'+e(a.answer)+'</p><h4>举个例子</h4><p>'+e(a.example)+'</p>'+(a.unknown==='无'?'':'<h4>尚不确定</h4><p>'+e(a.unknown)+'</p>')+cost+'</div>';
    $('#bsReply').scrollIntoView({block:'nearest'});
   });}finally{input.readOnly=false;}})();
  };
 }
 function rank(query,rows,choose,related=false){
  if(!query.trim()||!rows.length)return;
  const list=searchSamples(rows);
  dialog(related?L.similar:L.look,'<form id="bsRank"><label>查找内容<textarea required maxlength="480" rows="2">'+e(clip(query,480))+'</textarea></label>'+
   '<details class="bsSamples"><summary>发送范围 · '+list.length+' 条'+(rows.length>24?'候选摘要':'摘要')+'</summary>'+
   list.map(({text,label},k)=>'<label><input type="checkbox" name="row" value="'+k+'" checked><span><b>'+e(clip(label,38))+'</b><small>'+e(text)+'</small></span></label>').join('')+'</details>'+
   '<p class="bsHelp">把查找内容和勾选的摘要发给 OpenAI。'+(rows.length>24?'已在本机初选 24 条。取消勾选即可排除。':'')+'</p><div class="bsEnd"><button class="primary">'+i('search')+'查找相近内容</button></div><div id="bsRankOutput" aria-live="polite"></div></form>','bsPop');
  const f=$('#bsRank'),btn=$('button',f);
  f.onsubmit=ev=>{
   ev.preventDefault();$('#fault').hidden=true;
   const selected=$$('input:checked',f).map(x=>list[Number(x.value)]);
   if(!selected.length){ctx.error('请至少选一条摘要。');return;}
   const lines=selected.map(x=>x.text),question=$('textarea',f).value.trim();
   if(!question)return;
   const output=$('#bsRankOutput');
   output.replaceChildren();
   const fields=$$('textarea,input',f);
   for(const field of fields)field.disabled=true;
   handle(()=>ask(btn,{task:related?'related':'search',lines,question},(v,fee)=>{
    const sorted=v.map(k=>selected[k.index]);
    output.innerHTML='<h3>按意思相近程度排列</h3>'+sorted.slice(0,8).map((row,k)=>'<button type="button" data-ranked="'+k+'"><span>'+e(clip(row.label,64))+'<small>'+e(clip(row.excerpt,86))+'</small></span>'+i('chev')+'</button>').join('')+fee;
    for(const b of $$('[data-ranked]',output))b.onclick=()=>{close();choose(sorted[+b.dataset.ranked]);};
    output.scrollIntoView({block:'start'});
   }).finally(()=>{for(const field of fields)field.disabled=false;}))();
  };
 }
 return {budget,load,ask,query,rank,get status(){return status;}};
}
