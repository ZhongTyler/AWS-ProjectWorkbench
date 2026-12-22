import {clockStamp,canonicalTime} from 'awb-clock';
import {isTrial,rowBy,actor,render,projected,resize,cameraFor,stampFor,sceneSpec,cleanSide,description,label,tone,sideFor,sideKey,bounds} from './render.js';
import {plates} from './plates.js';
import {models,markers,meta,weapons,directions} from './find.js';
import {icon,esc,btn,on,idAttr,$,$$,sel,options,toast,time,motion} from './ui.js';

export function variantTitle(s){
 const r=rowBy(s.id);return r.variants?r.variants.labels[s.variant]:description(s)
}
export const fullName=s=>label(s)+(rowBy(s.id).variants?' · '+variantTitle(s):'');
export function primaryName(s){
 const r=rowBy(s.id); return (r.variants?.key==='load_variant'?'第'+(s.variant?' 2':' 3')+' 稿':variantTitle(s))
}
const fmt=(n,unit=true)=>(Math.round(n*120))+(unit?' 步':'');
const stampOnly=(t,d)=>Math.min(d,Math.max(0,t));
const KEY='animationwb-local-1';
function actorState(a){
 const snap=a.extra(),s=snap?.lanes?.[a.s.variant]||snap;
 const phase=s?.attack?.kind||s?.state||null;
 return {clock:a.source(),phase:typeof phase==='string'?phase:null}
}
function versionPicker(s){
 const r=rowBy(s.id);
 if(r.variants){
   return sel('variant',r.variants.labels.map((k,i)=>[i,r.variants.key==='load_variant'?(i?'第 2 稿':'第 3 稿'):k]),s.variant,'版本或动作变化','pill-sel')
 }
 if(r.models.length>1){
   return sel('model',r.models.map(m=>[m,models[m]+(isTrial(r,m)?' · 试套':'')]),s.model,'换模型','pill-sel')
 }
 return ''
}
const jumpTypes=new Set(['start','hit','switch','release','break','hurt','catch','death','relayClose','full']);
function jumpable(m,action){
 if((action==='evade'&&m.type==='dash')||(action==='contest'&&m.type==='enemySwing'))return true;
 if(action==='window'&&m.type==='relayClose')return true;
 return jumpTypes.has(m.type)&&m.label!=='接力结束'
}
// One destination per instant on an unshifted relay. Keep the full event
// descriptions and lanes in the accessible label. No changes to recordings.
function relayStops(jump,tag){
 const stops=[];
 for(const event of jump){
   if(stops.at(-1)?.[0].frame===event.frame)stops.at(-1).push(event);
   else stops.push([event])
 }
 const priority=['relayClose','hit','switch','catch','start','release'];
 const result=stops.map(events=>{
   const primary=events.find(e=>e.index===2)||priority.map(t=>events.find(e=>e.type===t)).find(Boolean)||events[0];
   return {...primary,details:events.map(tag).join('、')}
 });
 const counts=new Map(),seen=new Map();
 for(const e of result){const key=tag(e);counts.set(key,1+(counts.get(key)||0))}
 for(const e of result){
   const key=tag(e);
   if(counts.get(key)<2)continue;
   const order=1+(seen.get(key)||0);seen.set(key,order);
   e.display=key+' '+order;
   e.details=e.details.replace(key,e.display)
 }
 return result
}
function eventAt(s,kind){
 const m=markers(s);
 const k=m.find(p=>kind==='start'?p.type==='start':kind==='hit'?p.type==='hit'&&['命中','强化命中','技能命中','蓄力命中'].includes(p.label):kind==='release'?p.type==='release':false);
 return k?.at
}
const defaultState=sides=>({sides,time:0,camera:cameraFor(sides[0]),loop:true,rate:1,grid:false,offset:0,align:'raw'});
export function readyPose(sides,t=0,play=true,cam){
 const p=defaultState(sides.map(cleanSide));
 p.time=t;p.play=play&&motion();if(cam)p.camera=cam;return p
}
function backAndWheel(el){
 const ref=el.p.sides[0],row=rowBy(ref.id);
 const board=plates(ref).length;
 return '<div class="clip-tools">'+(board&&!el.dual?btn('boards','photo','图板','plain view-board','','查看图板'):'')+''+btn('guide-context','book','', 'plain tool','','制作指南')+btn('extra','dots','','plain tool','','更多选项')+'</div>'
}
export class Studio{
 constructor(host,pose,app){
  this.el=host;this.app=app;
  this.p={...defaultState(pose.sides),...structuredClone(pose)};
  this.p.sides=this.p.sides.map(cleanSide);
  this.renderers=[];this.alive=true;this.ready=false;this.time=Number.isFinite(pose.time)?pose.time:0;
  this.offset=this.p.offset||0;this.playing=false;this.auto=pose.play;this.pin=pose.point;
  this.grid=Boolean(this.p.grid);this.loop=this.p.loop!==false;this.speed=this.p.rate||1;this.camera={...this.p.camera};this.range=null;
  this.mount();this.prepare()
 }
 mount(){
  const sides=this.p.sides,s=sides[0],r=rowBy(s.id),dual=sides.length===2;
  const hasControls=r.variants||r.models.length>1;
  this.el.className='studio'+(dual?' dual':'');
  this.el.dataset.primary=r.id;
  const selects=r.steps?(this.app.isProject()&&!this.app.canBack()?'':sel('stepweapon',weapons.map((v,i)=>[i,v]),Math.floor(s.step/8),'移动交锋武器'))+sel('direction',directions.map((v,i)=>[i,v]),s.step%8,'移动方向'):'';
  const project=this.app.isProject();
  const title=r.steps?'移动交锋':project&&!this.app.canBack()?r.name:label(s);
  const phone=project&&!dual&&!this.app.canBack()?this.app.projectSelect(r):'';
  const top='<header class="studio-head"><div class="motion-name">'+(this.app.canBack()?btn('return','prev','','plain tool back','','返回'):'')+'<div class="motion-label">'+phone+'<h2>'+esc(dual?'动作对照':title)+'</h2>'+
    (!dual&&r.kind==='project'?'<span class="version approval">'+esc(r.variants?.key==='load_variant'?(s.variant?'上一稿':'待体验'):r.asset==='edge-m23'&&r.variants&&s.variant===0?'三武试锋 · 原版':(r.status||r.pack))+'</span>':!dual&&r.kind==='proxy'?'<span class="version">骨架预览 · 仅供参考</span>':'')+'</div></div>'+
    '<div class="clip-actions">'+(dual?btn('swap-ref','exchange','换参考','sub')+btn('leave-compare','x','结束对照','soft'):selects+versionPicker(s)+
    btn('compare','comp','对照','sub')+this.app.saveButton(r.id)+this.app.pickButton(r.id))+
    backAndWheel(this)+'</div></header>';
  const boards=sides.map((s,i)=>{
    const r=rowBy(s.id);
    const bar=dual?'<div class="side-bar"><div class="side-id"><span class="role">'+(i?'参考':'主看')+'</span><span class="label">'+esc(label(s))+'</span></div><div class="side-ver">'+esc(primaryName(s))+'</div></div>':'';
    return '<article class="screen" data-column="'+i+'">'+bar+'<div class="stage" tabindex="0" role="region" aria-label="'+esc((i?'参考 ':'')+label(s)+'。拖动旋转，滚轮缩放')+'" style="--low:'+tone(r)[0]+'"><canvas data-canvas="'+i+'" role="img" aria-label="'+esc(fullName(s))+'"></canvas>'+
    '<div class="loading"><i></i><span>载入动作…</span></div><div class="gap" hidden>这段时间没有对应画面</div><div class="spot" hidden>'+icon('mark',28)+'</div><div class="trial" hidden>试套</div></div></article>'
  }).join('');
  const nav=btn('camera','', '正面','cam','data-az="0"')+btn('camera','', '侧面','cam','data-az="90"')+btn('camera','', '背面','cam','data-az="180"');
  const control='<div class="camera-panel">'+nav+'</div><div class="tools-panel">'+btn('frame','focus','','cam tool','','恢复原视角')+btn('enlarge','expand','','cam tool','','全屏')+'</div>';
  const markersBar='<div class="jumps" hidden></div>';
  const ctrl='<div class="transport"><div class="keys">'+btn('stepback','stepback','','plain tool','','上一步（←）')+btn('play','play','','solid round tool','','播放（空格）')+btn('step','step','','plain tool','','下一步（→）')+
    btn('loop','loop','','plain tool',on(this.loop),'循环播放')+'</div><div class="timebox">'+btn('time','','','plain seektext','','跳到指定步数')+'<span class="max-time"></span></div>'+
    sel('speed',[[.25,'0.25×'],[.5,'0.5×'],[.75,'0.75×'],[1,'1×'],[1.5,'1.5×'],[2,'2×']],this.speed,'播放速度','speed')+
    (dual?btn('sync','exchange','对齐','plain sync','','对齐两段动作'):'')+'<div class="flex"></div>'+
    '<div class="annotate">'+btn('annotate','pin','记下这一刻','primary','','记下这一刻')+'</div></div>';
  this.el.innerHTML=top+'<div class="boards">'+boards+'<div class="viewtools">'+control+'</div></div><div class="under">'+markersBar+
    '<div class="ruler"><div class="ticks"></div><input aria-label="播放进度" type="range" min="0" max="1" step="any" value="0" data-key="seek"></div>'+ctrl+'</div>';
  this.canvases=$$('canvas',this.el);this.stages=$$('.stage',this.el);
  this.scrub=$('[data-key="seek"]',this.el);
  this.clock=$('[data-act="time"]',this.el);this.total=$('.max-time',this.el);this.button=$('[data-act="play"]',this.el);
  this.timeEl=$('.timebox',this.el);
  this.wrap=$('.boards',this.el);
  this.stages.forEach((n,i)=>this.bindView(n,i));
  this.scrub.onpointerdown=()=>this.pause();
  this.scrub.oninput=()=>{
    this.pause();
    const v=Number(this.scrub.value),t=this.startTime+v*(this.endTime-this.startTime);
    // A shared lane slider represents actual simulation steps. Replaying
    // from a fractional cursor forces every forward drag back to step zero.
    // Leave offsets, saved poses, explicit time input and exact ends intact.
    const sharedGrid=!this.offset&&this.startTime===0&&v>0&&v<1&&
      this.renderers.every(a=>a.row.kind==='project'&&a.row.variants?.key==='lane'&&
        Math.abs(a.duration*120-Math.round(a.duration*120))<1e-8);
    this.seek(sharedGrid?Math.round(t*120)/120:t,true)
  };
  this.observer=new ResizeObserver(()=>{if(this.ready)this.draw()});this.observer.observe(this.wrap);
  this.el.addEventListener('change',this.onchange=e=>{const k=e.target.dataset.key;if(!k)return;
    if(k==='speed')this.speed=Number(e.target.value);
    if(k==='showBeats'){
      this.showBeats=e.target.value;this.realign();this.seek(this.time,true);
      $('[data-key="showBeats"]',this.el)?.focus({preventScroll:true});return
    }
    if(k==='project-motion'){this.app.projectAction(e.target.value);return}
    if(['model','variant','stepweapon','direction'].includes(k)){
      this.pause();let s={...this.p.sides[0]};
      if(k==='model')s.model=e.target.value;
      if(k==='variant')s.variant=Number(e.target.value);
      if(k==='stepweapon')s.step=Number(e.target.value)*8+s.step%8;
      if(k==='direction')s.step=Math.floor(s.step/8)*8+Number(e.target.value);
      this.app.modify(s,this.snapshot())
    }
  });
  this.el.addEventListener('click',this.onclick=e=>{
   const tgt=e.target.closest('[data-act]');if(!tgt||tgt.disabled)return;
   const a=tgt.dataset.act;
   if(a==='play')this.toggle();
   if(a==='step'||a==='stepback')this.step(a==='step'?1:-1);
   if(a==='loop'){this.loop=!this.loop;tgt.setAttribute('aria-pressed',String(this.loop))}
   if(a==='frame'){this.camera=cameraFor(this.p.sides[0]);this.draw()}
   if(a==='camera'){this.camera={...this.camera,yaw:Number(tgt.dataset.az),pitch:7,x:0,y:0,zoom:1};this.draw()}
   if(a==='enlarge'){this.full()}
   if(a==='jump'){this.pause();this.seek(+tgt.dataset.t,true)}
  });
  this.el.dataset.ready='false';this.updateControls(false)
 }
 updateControls(enabled){
   for(const n of $$('button[data-act],input,select',this.el))if(['play','step','stepback','annotate','time','sync','compare','jump'].includes(n.dataset.act)||n===this.scrub)n.disabled=!enabled
 }
 async prepare(){
  try{
   const list=await Promise.all(this.p.sides.map(async(s,i)=>{
     const a=await actor(s,{abort:()=>!this.alive});if(!this.alive){a.dispose();return}
     this.renderers[i]=a;return a
   }));
   if(!this.alive)return;
   this.ready=true;
   if(list[1]&&this.p.align==='auto'){
     const pair=this.p.sides[0].id===this.p.sides[1].id?null:this.autoOffset('start');this.offset=pair??0;this.p.align=pair===null?'raw':'start'
   }
   this.realign();this.seek(this.time,false);this.el.dataset.ready='true';
   $$('.loading',this.el).forEach(n=>n.hidden=true);
   this.p.sides.forEach((s,i)=>{if(isTrial(rowBy(s.id),s.model))$('.trial',this.stages[i]).hidden=false});
   this.updateControls(true);if(this.auto&&!document.hidden&&!this.app.busy())this.play()
  }catch(e){
   if(!this.alive)return;
   this.pause();this.ready=false;
   console.warn('preview',e.message);
   this.el.dataset.ready='error';
   $$('.loading',this.el).forEach(n=>{n.hidden=false;n.innerHTML='<span>无法加载这一版动作</span>'+btn('retry','replay','重试','sub')});
   this.updateControls(false)
  }
 }
 get dual(){return this.p.sides.length>1}
 autoOffset(k){
    if(!this.dual)return null;if(k==='raw')return 0;
    let a=eventAt(this.p.sides[0],k),b=eventAt(this.p.sides[1],k);
    return a==null||b==null?null:b-a
 }
 realign(){
   this.startTime=this.dual?Math.min(0,-this.offset):0;
   this.endTime=Math.max(this.renderers[0].duration,this.dual?this.renderers[1].duration-this.offset:0);
   this.total.textContent='/ '+time(this.endTime-this.startTime)+' 秒';
   if(this.dual){
    $('[data-act="sync"] span',this.el).textContent=({raw:'按开头',start:'按出招',hit:'按命中',release:'按离手',manual:'按标记'})[this.p.align]||'对齐'
   }
   let jump=[];
   this.p.sides.forEach((s,index)=>{
     const action=rowBy(s.id).asset==='relay-m45'?sceneSpec(s).params.action:null;
     for(const m of markers(s)){
       if(!jumpable(m,action))continue;
       let t=m.at-(index?this.offset:0);
       const dup=jump.find(e=>Math.abs(e.t-t)<1e-6&&e.label===m.label);
       if(dup){if(dup.index!==index)dup.index=2;continue}
       jump.push({...m,t,index})
     }
   });
   if(this.p.sides[0].id==='third'&&(!this.dual||this.p.sides[1].id==='third'&&Math.abs(this.offset)<1e-8)){
     jump=[['起势',31],['后举',97],['蓄力',118],['前砸',146],['收势',204]].map(([label,frame])=>({label,frame,t:frame/120,index:this.dual?2:0}))
   }
   jump.sort((a,b)=>a.t-b.t);
   const bar=$('.jumps',this.el);
   bar.hidden=!jump.length;
   // Present matching three-strike sequences by strike. Keep every marker available.
   const lane=(i,type)=>markers(this.p.sides[i]).filter(m=>m.type===type);
   const strikes=i=>lane(i,'hit').length===3&&lane(i,'start').length===3;
   const together=this.dual&&rowBy(this.p.sides[0].id).nativePair&&this.p.sides[0].id===this.p.sides[1].id&&
       Math.abs(this.offset)<1e-8&&jump.every(m=>m.index===2)&&strikes(1);
   const ordered=(!this.dual||together)&&jump.length===6&&jump.every((m,i)=>m.type===(i%2?'hit':'start'));
   const simple=jump.every(m=>m.type==='start'||m.type==='hit'&&m.label==='命中')&&strikes(0)&&
      (ordered||this.dual&&this.p.sides[0].id===this.p.sides[1].id&&jump.length>6&&strikes(1));
   let chooser='';
   if(simple){
     this.showBeats=this.showBeats||'0hit';
     const groups=ordered?[['0hit','命中'],['0start','出招']]:[['0hit','主看命中'],['1hit','参考命中'],['0start','主看出招'],['1start','参考出招'],['all','全部标记']];
     chooser=sel('showBeats',groups,this.showBeats,'选择要定位的时刻','event-choice');
     if(this.showBeats!=='all'){
       const index=Number(this.showBeats[0]);
       jump=lane(index,this.showBeats.slice(1)).map((m,j)=>({...m,t:m.at-(index?this.offset:0),index,ordinal:['第一击','第二击','第三击'][j]}))
     }
   }
   const tag=m=>(this.dual?['主看 · ','参考 · ',''][m.index]:'')+m.label;
   const primary=this.p.sides[0].id;
   if(!simple&&!this.offset&&(rowBy(primary).asset==='relay-m45'||primary==='relay')&&this.p.sides.every(s=>s.id===primary))jump=relayStops(jump,tag);
   bar.classList.toggle('short-set',!!chooser&&this.showBeats!=='all');
   bar.classList.toggle('single-chain',!chooser&&!this.dual&&jump.length===6&&jump.every(m=>m.label.length<=2));
   bar.innerHTML=chooser+jump.map(m=>{
      const target=tag(m),hint=(m.details||target)+' · 第 '+m.frame+' 步';
      const title=m.ordinal||m.display||target;
      return btn('jump','',title,'jump','data-t="'+m.t+'"',m.ordinal?m.ordinal+' · '+hint:hint).replace('</button>',(m.ordinal?'<small>'+time(m.at)+' 秒</small>':'')+'</button>')
   }).join('');
   this.jumps=$$('.jump',bar);
   $('.ticks',this.el).innerHTML=jump.map(k=>'<i style="left:'+Math.min(100,100*(k.t-this.startTime)/(this.endTime-this.startTime))+'%"></i>').join('');
   this.time=stampOnly(this.time-this.startTime,this.endTime-this.startTime)+this.startTime
 }
 seek(t,manual=false){
   if(!this.ready||!Number.isFinite(t))return;
   t=bounds(t,this.startTime,this.endTime);this.time=t;
   this.renderers.forEach((a,i)=>{
    const t0=t+(i?this.offset:0);
    const outside=t0<-1e-7||t0>a.duration+1e-7;
    const zone=this.stages[i];zone.classList.toggle('blank',outside);$('.gap',zone).hidden=!outside;
    if(!outside)a.seek(stampOnly(t0,a.duration))
   });
   this.draw();
   const v=(t-this.startTime)/(this.endTime-this.startTime);
   this.scrub.value=v;this.scrub.style.setProperty('--fill',v*100+'%');
   this.scrub.setAttribute('aria-valuetext',time(t-this.startTime)+' 秒');
   this.clock.innerHTML='<b>'+time(t-this.startTime)+'</b><small>'+fmt(t-this.startTime)+'</small>';
   this.clock.title='跳到指定步数 · 当前 '+fmt(t-this.startTime);
   let selected=null;
   for(const j of this.jumps){
     const yes=Math.abs(+j.dataset.t-t)<.0039;
     if(yes)selected=j;j.classList.toggle('at',yes)
   }
   if(selected&&manual){const box=selected.parentElement;box.scrollLeft=selected.offsetLeft-box.offsetLeft-box.clientWidth/2+selected.clientWidth/2}
   this.el.dataset.tick=Math.round((this.time-this.startTime)*120);
   this.el.dataset.moment=this.time.toFixed(8)
 }
 draw(){
   if(!this.ready||!this.alive)return;
   const sizes=this.canvases.map((canvas,i)=>{
     const w=this.stages[i].clientWidth,h=this.stages[i].clientHeight;
     const mult=Math.min(1.65,devicePixelRatio,Math.sqrt(1480000/(w*h||1)));
     resize(canvas,w,h,mult);return [canvas.width,canvas.height]
   });
   let height,center;
   if(this.dual&&this.p.sides[0].model===this.p.sides[1].model&&this.p.sides.every(s=>s.id===this.p.sides[0].id)){
     const union=this.renderers.map((a,i)=>projected(a,this.camera,...sizes[i],'main'));
     const [a,b]=union.map(q=>q.ext);
     const left=Math.min(a.minX,b.minX),right=Math.max(a.maxX,b.maxX),lo=Math.min(a.minY,b.minY),hi=Math.max(a.maxY,b.maxY);
     center={x:(left+right)/2,y:(lo+hi)/2};
     height=Math.max(...sizes.map(([w,h])=>Math.max((right-left)*h/w,hi-lo)*1.145/this.camera.zoom))
   }
   for(const [i,a] of this.renderers.entries()){
     const stage=this.stages[i],dot=$('.spot',stage),can=this.canvases[i];
     if(stage.classList.contains('blank')){dot.hidden=true;continue}
     const frame=render(a,can,this.camera,{grid:this.grid,height,center,neutral:true});this.frames??=[];this.frames[i]=frame;
     const pt=this.pin;
     dot.hidden=!(pt&&pt.side===i&&Math.abs(this.time-pt.time)<.004&&(pt.plane?['pitch','yaw']:['zoom','pitch','yaw','x','y']).every(k=>Math.abs((pt.cam[k]||0)-(this.camera[k]||0))<1e-5));
     if(!dot.hidden){
        const [x,y]=this.pinXY(i,pt);
        dot.hidden=x<0||x>1||y<0||y>1;
        dot.style.left=x*100+'%';dot.style.top=y*100+'%'
     }
   }
   $$('[data-act="camera"]',this.el).forEach(n=>n.setAttribute('aria-pressed',String(Math.abs((+n.dataset.az-this.camera.yaw)%360)<1e-4)));
   this.el.dataset.yaw=this.camera.yaw.toFixed(2)
 }
 pinXY(i,pt=this.pin){
   const f=this.frames[i];
   if(!pt?.plane||!f)return [pt.x,pt.y];
   return [.5+(pt.plane[0]-f.cx)/f.fullW,.5-(pt.plane[1]-f.cy)/f.fullH]
 }
 step(dir){
  if(!this.ready)return;this.pause();
  const local=this.time-this.startTime;
  const tick=dir>0?Math.floor(local*120+1e-6)+1:Math.ceil(local*120-1e-6)-1;
  this.seek(this.startTime+tick/120,true)
 }
 play(){
  if(!this.ready||this.playing||!this.alive||this.app.busy())return;
  if(this.time>=this.endTime-.00001)this.seek(this.startTime);
  this.playing=true;this.el.dataset.playing='yes';this.button.innerHTML=icon('pause');this.button.title='暂停（空格）';this.button.setAttribute('aria-label',this.button.title);
  const advance=now=>{
    if(!this.playing||!this.alive)return;
    if(document.hidden||this.app.busy()){this.pause();return}
    const dt=Math.max(0,Math.min(.25,(now-last)/1000));last=now;raw+=dt*this.speed;
    if(raw>this.endTime){
      if(!this.loop){this.seek(this.endTime);this.pause();return}
      raw=this.startTime+(raw-this.endTime)%(this.endTime-this.startTime)
    }
    const t=this.startTime+Math.floor((raw-this.startTime)*120+1e-6)/120;
    if(Math.abs(t-this.time)>.001)this.seek(t);
    this.raf=requestAnimationFrame(advance)
  };
  let raw=this.time,last=performance.now();
  this.raf=requestAnimationFrame(advance)
 }
 pause(){
  this.auto=false;this.playing=false;cancelAnimationFrame(this.raf);
  if(!this.alive)return;
  this.el.dataset.playing='no';this.button.innerHTML=icon('play');this.button.title='播放（空格）';this.button.setAttribute('aria-label',this.button.title)
 }
 toggle(){if(this.playing)this.pause();else this.play()}
 bindView(el,i){
    let start=null,pinch=0;const touches=new Map();
    // A marker reopens the note on pointerup. Prevent the same touch from
    // generating a second click on a newly exposed button underneath it.
    el.addEventListener('touchstart',e=>{
      if(this.app.marking()&&e.cancelable)e.preventDefault()
    },{passive:false});
    el.onpointerdown=e=>{
      if(!this.ready||e.button>1)return;
      el.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(touches.size===2){const [a,b]=[...touches.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);start=null;return}
      start={x:e.clientX,y:e.clientY,c:{...this.camera},move:e.shiftKey||e.button===1,drag:false}
    };
    el.onpointermove=e=>{
     if(!touches.has(e.pointerId))return;touches.set(e.pointerId,[e.clientX,e.clientY]);
     if(touches.size===2){
       const [a,b]=[...touches.values()],gap=Math.hypot(a[0]-b[0],a[1]-b[1]);
       if(pinch>1){this.camera.zoom=bounds(this.camera.zoom*gap/pinch,.48,3.6);this.draw()}pinch=gap;return
     }
     if(!start)return;
     const x=e.clientX-start.x,y=e.clientY-start.y;
     if(Math.abs(x)+Math.abs(y)<4&&!start.drag)return;start.drag=true;
     if(start.move){this.camera.x=bounds(start.c.x-x/el.clientWidth,-1,1);this.camera.y=bounds(start.c.y+y/el.clientHeight,-1,1)}
     else{this.camera.yaw=(start.c.yaw-x*.45)%360;this.camera.pitch=bounds(start.c.pitch+y*.3,-12,82)}
     this.draw()
    };
    el.onpointerup=e=>{
     const point=start;
     touches.delete(e.pointerId);start=null;if(!point||point.drag)return;
     if(this.app.marking()){
       if(this.app.markingSide()!==i){toast('请在选中的一侧标记');return}
       if(el.classList.contains('blank')){toast('这一侧没有对应画面');return}
       const rect=el.getBoundingClientRect();
       const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height,f=this.frames[i];
       this.pin={side:i,x,y,plane:[f.cx+(x-.5)*f.fullW,f.cy+(.5-y)*f.fullH],cam:{...this.camera},time:this.time};this.draw();this.app.finishPoint(i)
     }else this.toggle()
    };
    el.onpointercancel=e=>{touches.delete(e.pointerId);start=null};
    el.addEventListener('wheel',e=>{
     if(!this.ready||e.ctrlKey||Math.abs(e.deltaY)<1)return;
     e.preventDefault();this.camera.zoom=bounds(this.camera.zoom*Math.exp(-e.deltaY*.0016),.48,3.6);this.draw()
    },{passive:false})
 }
 full(){
    const on=document.body.classList.toggle('cinema');const el=$('[data-act="enlarge"]',this.el);el.innerHTML=icon(on?'reduce':'expand');el.title=on?'退出全屏':'全屏';el.setAttribute('aria-label',el.title);
    this.el.classList.toggle('cinema-mode',on);requestAnimationFrame(()=>this.draw())
 }
 snapshot(single=null){
  const list=single===null?this.p.sides:[this.p.sides[single]];
  const time0=this.time+(single===1?this.offset:0),choice=this.p.align;
  const marker=this.pin&&!$('.spot',this.stages[this.pin.side])?.hidden&&Math.abs(this.time-this.pin.time)<.004&&(single===null||this.pin.side===single)?structuredClone(this.pin):null;
  if(marker&&single!==null){const [x,y]=this.pinXY(single,marker);marker.side=0;marker.time=time0;marker.x=x;marker.y=y}
  const sources=this.renderers.map(a=>a?actorState(a):null);
  return {format:KEY,sides:structuredClone(list),time:time0,camera:{...this.camera},loop:this.loop,rate:this.speed,grid:this.grid,
      offset:single===null?this.offset:0,align:single===null?choice:'raw',point:marker,play:false,
      versions:list.map(stampFor),sources:single===null?sources:[sources[single]]}
 }
 destroy(){
   this.alive=false;this.pause();this.observer.disconnect();
   this.el.removeEventListener('click',this.onclick);this.el.removeEventListener('change',this.onchange);
   this.renderers.forEach(a=>a?.dispose());this.renderers=[];this.el.innerHTML='';
   document.body.classList.remove('cinema')
 }
}
function stable(value){
 if(!value||typeof value!=='object')return value;
 if(Array.isArray(value))return value.map(stable);
 return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]))
}
const sameData=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const finiteCamera=c=>!!c&&[c.yaw,c.pitch,c.zoom,c.x,c.y].every(Number.isFinite)&&c.zoom>0&&c.zoom<=30;
export function precise(p){
 try{
  if(!p||p.format!==KEY||p.sides?.length!==1||p.versions?.length!==1||!Number.isFinite(p.time)||!finiteCamera(p.camera))return false;
  const s=cleanSide(p.sides[0]),r=rowBy(s.id),v=stampFor(s),info=meta(s);
  const end=info?.duration??(r.kind==='proxy'?r.duration:null);
  if(!Number.isFinite(end)||v!==p.versions[0]||info&&v!==info.stamp||p.time<0||p.time>end+1e-9)return false;
  if(p.point){
   const marker=p.point;
   if(marker.side!==0||Math.abs(marker.time-p.time)>.0000001||!Number.isFinite(marker.time)||!finiteCamera(marker.cam)||!Number.isFinite(marker.x)||!Number.isFinite(marker.y)||marker.plane&&(!(Array.isArray(marker.plane)&&marker.plane.length===2)||!marker.plane.every(Number.isFinite)))return false;
  }
  if(r.kind!=='project')return true;
  if(p.sources?.length!==1)return false;
  const source=p.sources[0]?.clock;
  if(!source||!info.input||!Array.isArray(source.timeline)||!Array.isArray(info.input.timeline))return false;
  const expected=clockStamp({timeline:info.input.timeline},canonicalTime(Math.min(info.duration,p.time)));
  const {clock,...settings}=source;
  return sameData(settings,info.input)&&expected.rule===clock?.rule&&expected.tick===clock.tick&&Number.isFinite(clock.remainder)&&Math.abs(expected.remainder-clock.remainder)<1e-8&&sameData(expected.inputs,clock.inputs)
 }catch{return false}
}

// A note always belongs to one side. Keep the other take as an optional
// local reference only. Its absence must never invalidate the selected take.
export function notePair(n){
 const p=n.pose,c=n.companion;
 if(!c||![0,1].includes(c.at)||!precise(p)||!precise(c.take))return null;
 if(!['raw','manual','start','hit','release'].includes(c.align)||!Number.isFinite(c.offset))return null;
 const both=c.at?[c.take,p]:[p,c.take],time=both[0].time;
 if(Math.abs(time+c.offset-both[1].time)>1e-8)return null;
 return {...p,sides:both.map(x=>x.sides[0]),versions:both.map(x=>x.versions[0]),
   sources:both.map(x=>x.sources[0]),time,align:c.align,offset:c.offset,play:false,
   point:p.point?{...p.point,side:c.at,time}:null}
}
