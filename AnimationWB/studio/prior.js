import {esc,btn,time} from './ui.js';
const states={submitted:'已提交',verified:'已复验',received:'项目已接收',returned:'项目已交回',private:''};
export function earlier(){
 return '<details class="earlier"><summary>早期意见与标记</summary><div class="prior-list"></div></details>'
}
export function bindEarlier(dlg){
 const load=async details=>{
   const target=details.querySelector('.prior-list');
   target.textContent='正在读取…';
   try{
     const response=await fetch('/earlier',{signal:AbortSignal.timeout(6000),cache:'no-store'});
     if(!response.ok)throw Error();
     const data=await response.json();if(!data.ready)throw Error();
     if(!target.isConnected)return;
     if(!data.records.length){target.textContent='此目录未接入早期意见。';return}
     const link=(url,title)=>url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+title+' ↗</a>':'';
     const rows=data.records.map(t=>{
       const meta=[t.kind==='pin'?'标记':'意见',t.time==null?'':time(t.time)+' 秒',states[t.state]].filter(Boolean).join(' · ');
       return '<article><strong>'+esc(t.title)+'</strong><small>'+esc(meta)+'</small>'+
         (t.text?'<p>'+esc(t.text)+'</p>':'')+(t.summary?'<p>'+esc(t.summary)+'</p>':'')+
         (t.recovery==='partial'?'<small>当时没有记录完整输入，可能无法还原同一帧。</small>':t.recovery==='text'?'<small>缺少原动作记录，只能查看文字。</small>':'')+
         link(t.link,'回到原记录')+link(t.after,'查看改稿')+'</article>'
     }).join('');
     target.innerHTML=rows+(!data.session&&data.records.some(t=>t.recovery!=='text')?
       '<p>要回看原画面，请先在同一浏览器打开原版 AnimationWB，再回来刷新。</p>'+btn('reload-old','replay','刷新','flat'):'')
   }catch{target.innerHTML='<p>暂时连不上原工作台。重新打开原版后，可再试一次。</p>'+btn('reload-old','replay','重试','flat')}
 };
 dlg.addEventListener('toggle',e=>{if(e.target.matches('.earlier[open]'))void load(e.target)},true);
 dlg.addEventListener('click',e=>{if(e.target.closest('[data-act="reload-old"]'))void load(e.target.closest('.earlier'))})
}
