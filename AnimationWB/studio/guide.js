import {icon,esc,btn,on,time} from './ui.js';
const topics=[['设计动作','玩家该看懂什么'],['选材与适配','怎么做出来'],['放进游戏','怎么验收']];
const image=(name,alt)=>'<img src="/art/'+name+'.webp" alt="'+esc(alt)+'">';
const frames=[['start','准备','抬起锤头',.39],['strike','发力','锤头向前落下',.52],['recover','收势','手臂回到身侧',.88]];
function figure(stage,phase){
 const tags=['准备','发力','收势'];
 return '<figure class="triptych">'+frames.map(([id,label,desc,f],i)=>'<button data-act="guide-watch" data-part="'+f+'" aria-label="看下击动作的'+label+'">'+image('demo_'+id+'_medium',desc)+'<span><b>'+label+'</b>'+desc+'</span></button>').join('')+'</figure>'
}
const drill=[
 ['in','举锤','切到游戏视角，遮住特效和提示。玩家还能看出守卫要往哪儿打吗？'],
 ['touch','触靶','锤碰到对手时，游戏是否同时判定命中？'],
 ['out','收势','各看一次命中、扑空和中途被打断。角色停在哪里，什么时候能再次行动？']
];
function rehearsal(){
 const pairs=drill.map(([key,title,tip],i)=>'<div class="paired-sight" data-pair="'+i+'" '+(i===1?'':'hidden')+'><figure>'+image('shield_play_'+key,'俯视 · '+title)+'<figcaption>游戏视角</figcaption></figure><figure>'+image('shield_side_'+key,'侧面 · '+title)+'<figcaption>侧面近看</figcaption></figure></div>').join('');
 const steps=drill.map(([key,title,tip],i)=>'<button data-act="guide-contact" data-i="'+i+'" '+on(i===1)+'><i></i><span>'+title+'</span></button>').join('');
 return '<div class="drill">'+pairs+'<div class="drill-track" role="group" aria-label="下击练习的三个时刻">'+steps+'</div><p class="drill-tip" aria-live="polite">'+drill[1][2]+'</p></div>'
}
export function contactStep(node,i){
 for(const pane of node.querySelectorAll('[data-pair]'))pane.hidden=Number(pane.dataset.pair)!==i;
 for(const step of node.querySelectorAll('[data-act="guide-contact"]'))step.setAttribute('aria-pressed',String(Number(step.dataset.i)===i));
 node.querySelector('.drill-tip').textContent=drill[i][2]
}
export function guide(section=0){
 const next=section<2?section+1:null;
 const stale=window.AWBSTATE?.cards?.includes(section)||window.AWBSTATE?.library;
 const path='<div class="guide-steps">'+topics.map(([primary,secondary],i)=>'<button class="guide-step" data-act="guide-turn" data-i="'+i+'" '+on(i===section)+'><small>0'+(i+1)+'</small><span><b>'+primary+'</b><em>'+secondary+'</em></span></button>').join(icon('go',17))+'</div>';
 const cards=[
  '<h3>先想清楚，玩家看到动作后要做什么决定。</h3><p>例如守卫准备下击。玩家要及时侧身，避开正面下击。</p>'+
   figure()+
   '<div class="guide-out"><b>要定下来</b><div>画出三个关键姿势，标明玩家还能躲开的最后一刻。起手留出判断时间，发力时让方向清楚，收势时让玩家看出能不能反击。</div></div><p>切到游戏视角，遮住特效和提示。玩家还能看出守卫要往哪儿打吗？</p>',
  '<h3>用三个姿势挑素材，先看节奏和重心。</h3>'+
   '<div class="choose-path"><span><strong>动作和装备都合适</strong>'+icon('down')+'先试用</span><span><strong>只有部分合适</strong>'+icon('down')+'保留发力，重做其余部分</span><span><strong>没有合适的</strong>'+icon('down')+'摆好关键姿势，再补中间帧</span></div>'+
   '<figure class="fit-pair"><button data-act="guide-watch" data-part=".52">'+image('demo_target_medium','守卫下击')+'<span>下击</span></button><button data-act="guide-fit">'+image('demo_target_large','守卫举锤示意')+'<span>同一时刻 · 举锤示意 '+icon('comp',15)+'</span></button></figure>'+
   '<p>换上目标角色，检查支撑脚有没有滑、锤有没有离手、肩膀会不会穿过锤柄。</p>'+
   '<div class="guide-out"><b>准备送审</b><div>保留一段能从待机进入、出手后还能接下一招的候选。</div></div>',
  '<h3>放回游戏，按实际输入和战斗速度看一次交锋。</h3>'+
   rehearsal()+
   '<div class="cause"><span>认不出招式</span><i>'+icon('go',16)+'</i><strong>看起手姿势</strong><span>手脚错位</span><i>'+icon('go',16)+'</i><strong>查角色适配</strong><span>还没碰到就掉血</span><i>'+icon('go',16)+'</i><strong>查伤害来源和判定时机</strong></div>'+
   '<div class="guide-out"><b>留给改稿</b><div>记下具体版本和出现问题的那一刻。改稿后，回到同一机位核对。</div></div>'
 ];
 return '<div class="guide-page">'+path+'<div class="guide-body">'+(stale?'<div class="empty"><h3>这段图解正在更新</h3><p>对应资料有变化，核对后再展示。</p></div>':cards[section])+'</div>'+
 '<footer class="foot"><span class="light guide-origin">以守卫下击为例 · 动作示意</span>'+
   (section?btn('guide-turn','prev','上一步','plain','data-i="'+(section-1)+'"'):'')+
   (next?btn('guide-turn','go',topics[next][0],'primary reverse','data-i="'+next+'"'):btn('close','check','回去看动作','primary'))+
   '</footer></div>'
}
