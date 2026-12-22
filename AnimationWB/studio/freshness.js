// Match what is currently open. No badge or maintenance control in the normal path.
import {btn,icon} from './ui.js';
export function suggest(q){
 const topics=[
   [/怎么设计动作|动作设计|设计动作|动作流程|制作流程|动作怎么做|制作指南|动作分解|设计思路|怎么看懂动作/,'设计动作','先确定玩家要看懂什么，拆成准备、发力和收势。'],
   [/怎么[找挑选].*(参考|素材|动作)|选材|适配|重定向|怎么试套|换模型|素材选择/,'选材与适配','把同一招套到两种身形上，看看脚、肩和武器的位置。'],
   [/怎么验收|动作验收|调试方法|如何验收|验收流程|怎么检查|放进游戏/,'放进游戏','对照两个角度，检查出手、接触和受击的先后。']
 ];
 const t=topics.findIndex(([re])=>re.test(q.trim().replaceAll(' ','')));
 if(t<0)return '';
 return '<div class="empty guide-hit">'+icon('book',28)+'<h3>'+topics[t][1]+'</h3><p>'+topics[t][2]+'</p>'+btn('guide','book','打开制作指南','sub','data-step="'+t+'"')+'</div>'
}
export function updates(state,rows){
 const note=document.querySelector('#freshness');
 const resize=()=>document.documentElement.style.setProperty('--notice-height',note.hidden?'0px':12+note.offsetHeight+'px');
 new ResizeObserver(resize).observe(note);
 const paint=()=>{
   const v=window.AWBSTATE||{};
   const isProject=state.workspace==='project'||state.studio?.p.sides.some(s=>rows.find(r=>r.id===s.id)?.kind==='project');
   document.body.classList.toggle('outdated',!!v.project);
   document.body.classList.toggle('decision-change',!!v.pendingDecision);
   const notices=[];
   if(v.offline)notices.push('连接中断，请重新打开 AnimationWB。');
   else{
     if(v.project&&isProject)notices.push('《雾港信号》有更新。这里仍是上一版，暂不能交给项目。');
     if(!isProject&&v.library)notices.push('素材目录有更新，暂时只能查阅原清单。');
     else if(!isProject&&v.restricted&&state.results.some(t=>t.r.kind==='proxy'))notices.push('部分骨架预览需要重新核对，暂时无法播放。')
   }
   note.hidden=!notices.length;note.textContent=notices.join(' ');resize();
 };
 let running;
 async function check(){
   if(document.hidden||running)return;
   running=true;
   try{
      const r=await fetch('/fresh',{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(!r.ok)throw Error('reopen');
      const next=await r.json();
      if(JSON.stringify(next)!==JSON.stringify(window.AWBSTATE))update(next)
   }catch{if(!window.AWBSTATE?.offline)update({...window.AWBSTATE,offline:true})}
   finally{running=false}
 }
 function update(next){
   window.AWBSTATE=next;paint();window.dispatchEvent(new CustomEvent('freshness'))
 }
 window.addEventListener('focus',check);
 document.addEventListener('visibilitychange',check);
 window.setInterval(check,45000);
 return paint
}
