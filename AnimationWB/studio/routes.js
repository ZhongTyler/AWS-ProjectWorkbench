import {rowBy,sideFor,cleanSide,sceneSpec,stampFor,cameraFor} from './render.js';
import {meta} from './find.js';
import {readyPose} from './player.js';

export function routeFor(params){
  const read=k=>params.get(k);
  const one=(k,min,max,otherwise)=>{
    if(!params.has(k))return otherwise;
    const d=read(k);
    if(!/^\d{1,8}$/.test(d)||Number(d)<min||Number(d)>max)throw Error('invalid '+k);
    return Number(d)
  };
  const asset=read('asset'),preset=read('preset');
  if(read('project')&&read('project')!=='FogHarbor')throw Error('project');
  let to=asset||preset?window.AWB.routes[asset+'/'+preset]:{id:read('id')||(read('open')==='third'?'third':'m3'),step:0};
  const row=rowBy(to?.id);
  if(!row||row.kind!=='project'||read('id')&&read('id')!==row.id)throw Error('clip');
  if(read('revision')&&![row.signature,row.revision].includes(read('revision')))throw Error('version');
  const side=cleanSide(sideFor(row,{step:to.step,variant:one('side',0,(row.variants?.values.length||1)-1,row.start||0)}));
  if(read('stamp')&&read('stamp')!==stampFor(side))throw Error('stale');
  const m=meta(side);
  if(!m||m.stamp!==stampFor(side))throw Error('unindexed');
  const frame=one('frame',0,Math.floor(m.duration*120+1e-6),read('open')==='third'&&row.id==='third'?118:null);
  const cam=cameraFor(side),view=read('view');
  if(view){
    if(!['front','side','angled'].includes(view))throw Error('camera');
    cam.yaw=view==='front'?0:view==='side'?90:cam.yaw;
  }
  return readyPose([side],(frame||0)/120,frame===null,cam)
}

// A portable locator carries no session data. Load only a registered model
// and a pinned take. Never fall through to a different clip on failure.
export function materialRoute(p){
 const r=rowBy(p.get('id'));
 if(!r||r.kind==='project'||p.get('scope')!=='materials'||p.has('project')||p.has('asset')||p.has('preset'))throw Error('scope');
 const s=cleanSide(sideFor(r,{model:p.get('model')}));
 if(p.get('stamp')!==stampFor(s))throw Error('version');
 const frames=meta(s);
 if(r.kind!=='proxy'&&(!frames||frames.stamp!==stampFor(s)))throw Error('preview');
 const time=p.has('frame')?Number(p.get('frame'))/120:null;
 if(time!==null&&(!/^\d{1,8}$/.test(p.get('frame'))||time>(frames?.duration??r.duration)+1e-9))throw Error('time');
 const original=readyPose([s],time??0,time===null);
 if(!p.has('with'))return {original};
 const ref=cleanSide(sideFor(r,{model:p.get('with')}));
 if(s.model===ref.model||p.get('withStamp')!==stampFor(ref)||meta(ref)?.stamp!==stampFor(ref))throw Error('pair');
 const pair=readyPose([s,ref],time??0,false);
 if(time===null)pair.time=original.time=Math.min(frames.duration,meta(ref).duration)*r.pose;
 if(pair.time>meta(ref).duration+1e-9)throw Error('time');
 return {original,pair}
}
