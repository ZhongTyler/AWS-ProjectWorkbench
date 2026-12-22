// Simulation time belongs to the asset, not to requestAnimationFrame.
// A presentation may end on a fraction. Never feed that fractional pose back
// into the next step. Resimulate from reset unless it is an actual grid point.
function twoLanes(snapshot){
 const a=snapshot?.lanes;
 const taken=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length>0;
 return Array.isArray(a)&&a.length===2&&taken(a[0])&&taken(a[1]);
}
export const clockVersion='grid120-input-v1';
const rate=120, eps=1e-9;
export const gridIndex=t=>Math.floor(t*rate+eps);
const close=(a,b)=>Math.abs(a-b)<1e-10;
export function canonicalTime(t){
 if(!Number.isFinite(t))throw Error('找不到这个动作时刻。');
 const point=Math.round(t*rate)/rate;
 return close(point,t)?point:t;
}
export const inputsOf=s=>s.timeline??s.config?.timeline??[];
export function clockStamp(s,t){
 const tick=gridIndex(t);
 return {rule:clockVersion,tick,remainder:t-tick/rate,
   inputs:inputsOf(s).filter(e=>e.at<=t+eps).map(e=>e.at)};
}
export function checkStamp(b){
 if(b.lane!==undefined&&(!['left','right','both'].includes(b.lane)||b.snapshot&&!twoLanes(b.snapshot)))throw Error('找不到这次查看的对照侧。');
 const duration=b.compiled?.duration_seconds??b.replay?.duration;
 checkTempo(b.tempo,duration);
 if(b.point!==undefined){
  const {x,y,side,k}=b.point||{};
  if((k!==undefined&&(!Number.isFinite(k)||k<=0||k>1e4))||!Number.isFinite(x)||Math.abs(x)>20||!Number.isFinite(y)||(k===undefined?(y<0||y>1):Math.abs(y-.5)>1)||
    (b.parallel===true||b.lane==='both'?![0,1].includes(side):side!==null))throw Error('画面上的标记位置无效。');
 }
 if(b.range!==undefined&&(!Array.isArray(b.range)||b.range.length!==2||!b.range.every(Number.isFinite)||
    b.range[0]<0||(!Number.isFinite(duration)||b.range[1]>duration+1e-8)||b.range[1]<=b.range[0]))throw Error('回看选段超出动作范围。');
 if(!Object.hasOwn(b,'clock'))return; // previous editions: only the saved snapshot can attest the pose
 if(!b.compiled||JSON.stringify(b.clock)!==JSON.stringify(clockStamp(b.compiled,b.time)))
  throw Error('播放记录与输入时间不一致。请打开原意见。');
}
// Command order is the compiler's order, including simultaneous inputs. The
// caller owns the runtime; a seek does not rebuild or evaluate the asset module.
export function advanceMotion(rt,s,cursor,requested){
 const duration=s.duration_seconds;
 if(!Number.isFinite(duration)||duration<0||duration>120)throw Error('动作时长超出可回看范围。');
 const target=canonicalTime(Math.max(0,Math.min(duration,requested)));
 const events=inputsOf(s);
 let {time,index}=cursor;
 if(target<time-eps||(!close(time,Math.round(time*rate)/rate)&&!close(target,time))||cursor.legacy){
  rt.reset();time=0;index=0;
 }
 const issue=()=>{
  while(index<events.length&&events[index].at<=time+eps){
   const {at,...command}=events[index++];rt.command(command);
  }
 };
 issue();
 while(time<target-eps){
  const edge=(gridIndex(time)+1)/rate;
  const end=Math.min(target,edge,events[index]?.at??Infinity);
  if(!Number.isFinite(end)||end<=time)throw Error('动作输入的时间顺序有误。');
  rt.step(end-time);time=end;issue();
 }
 return {time,index};
}
// A legacy export made via a single jump can have a different result. Only
// try the old jump when a snapshot exists. Never infer a missing sequence.
export function legacyJump(rt,s,t){
 rt.reset();let time=0,index=0;
 const timeline=s.config?.timeline||[];
 for(;;){
  while(index<timeline.length&&timeline[index].at<=time+eps){
   const {at,...command}=timeline[index++];rt.command(command);
  }
  if(time>=t-eps)break;
  const end=Math.min(t,time+1/rate,timeline[index]?.at??Infinity);
  if(!(end>time))throw Error('旧动作的输入顺序无法读取。');
  rt.step(end-time);time=end;
 }
 return {time,index,legacy:true};
}

// A retiming study changes only the time at which poses are shown. Source input
// edges, combat logic and saved simulation ticks remain in the original domain.
export function checkTempo(tempo,duration){
 if(tempo===undefined)return;
 const {pivot,shift}=tempo??{},tick=1/120;
 if(!Number.isFinite(duration)||!Number.isFinite(pivot)||pivot<2*tick||pivot>duration-2*tick||
   !Number.isInteger(shift)||Math.abs(shift)>120||pivot+shift*tick<tick-1e-9||
   pivot+shift*tick>duration-tick+1e-9||Object.keys(tempo).some(k=>!['pivot','shift'].includes(k)))
  throw Error('节奏点超出这段动作，请重新选择。');
}
export function retime(seconds,tempo,duration,inverse=false){
 if(!tempo?.shift)return seconds;
 const first=tempo.pivot,second=first+tempo.shift/120;
 const [x,y]=inverse?[second,first]:[first,second];
 const t=Math.max(0,Math.min(seconds,duration));
 return t<=x?t*y/x:y+(t-x)*(duration-y)/(duration-x);
}


// The owner only returns a compact witness. Rebuild the pose in the viewer;
// never put unrelated fields from a submission back into the project inbox.
export function replayEvidence(b){
 // Early single-type releases put the type on the observation, not in
 // the compiled result. The owner validates this fallback against the catalog.
 const {duration_seconds:duration,type=b.type,parameters}=b.compiled??{};
 if(!b.clock||!b.snapshot||!Number.isFinite(duration)||duration<=0||duration>120||typeof type!=='string'||!type||type!==b.type||
    !Number.isFinite(b.time)||b.time<0||b.time>duration+1e-8)throw Error('缺少可核实的动作现场。');
 checkStamp(b);
 const stable=value=>{
  if(typeof value==='number')return Math.round(value*1e7)/1e7;
  if(!value||typeof value!=='object')return value;
  if(Array.isArray(value))return value.map(stable);
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
 };
 if(JSON.stringify(stable(parameters))!==JSON.stringify(stable(b.params)))throw Error('动作设置与原现场不一致。');
 if(!Array.isArray(b.clock.inputs)||b.clock.inputs.some(x=>!Number.isFinite(x)||x<0||x>b.time+1e-8))throw Error('动作输入分段不完整。');
 const payload={clock:b.clock,binding:b.binding,asset:b.asset_id,type,duration,params:b.params,
   snapshot:b.snapshot,inputs:inputsOf(b.compiled)};
 return JSON.stringify(stable(JSON.parse(JSON.stringify(payload))));
}
export function replaySource(b){
 if(!b.files?.compiler||!b.files?.runtime||!b.revision||!b.binding)throw Error('缺少动作源版本。');
 return {mode:'contract-recompile-v1',compiler:b.files.compiler,runtime:b.files.runtime,
  revision:b.revision,binding:b.binding,inputs:[...b.clock.inputs]};
}
export async function verifyReplay(b,witness){
 if(!witness||witness.rule!==clockVersion||witness.tick!==b.clock?.tick||
    witness.duration!==b.compiled?.duration_seconds||!Number.isInteger(witness.tick)||
    JSON.stringify(witness.source)!==JSON.stringify(replaySource(b)))return false;
 const bytes=new TextEncoder().encode(replayEvidence(b));
 const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===witness.digest;
}
