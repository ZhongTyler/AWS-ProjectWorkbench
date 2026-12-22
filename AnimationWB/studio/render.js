import {choice,isTrial,receiptFor,rigFor,sideFor,sideKey} from './binding.mjs';
export {choice,isTrial,sideFor,sideKey};
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {advanceMotion,clockStamp} from 'awb-clock';
import {costume} from './costumes.js';
const data=window.AWB,byId=new Map(data.rows.map(r=>[r.id,r])),cache=new Map(),modules=new Map(),fits=new Map(),v=new T.Vector3();
export const bounds=(n,min,max)=>Math.max(min,Math.min(max,n));
const rgba={sea:['#e0eeea','#ccdeda','#336457'],ember:['#f8eae1','#e7d6cb','#805443'],amber:['#f3ebdf','#e7ddca','#725236'],ocean:['#e5eef4','#cedee6','#3c586d'],iris:['#efedf4','#ddd9ea','#675472'],rust:['#f5eae7','#ebdad5','#7a4b41'],ink:['#e8edf1','#d5e0e4','#445764'],sand:['#f4efe0','#e6dfcf','#746040']};
export const tone=(r)=>rgba[r.tone]||rgba.ink;
export const colour=r=>tone(r)[0];
const limit=(url,opts={})=>fetch(url,{...opts,signal:AbortSignal.timeout(18000)});
function prefab(key){
 if(!cache.has(key)){
   cache.set(key,(async()=>{
     const r=await limit('/media/'+key);
     if(!r.ok)throw Error([409,410].includes(r.status)?'原素材有变化，请刷新动作库。':'预览文件暂不可用。');
     return await new GLTFLoader(new T.LoadingManager().setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('只读取内嵌素材');return url})).parseAsync(await r.arrayBuffer(),'')
   })().catch(e=>{cache.delete(key);throw e}))
 }
 const v=cache.get(key);cache.delete(key);cache.set(key,v);
 if(cache.size>24)cache.delete(cache.keys().next().value);
 return v
}
function script(key){
 if(!modules.has(key)){
  const req=new Promise((ok,no)=>{
   const s=document.createElement('script');s.onload=()=>ok(window.animRuntimes[key]);s.onerror=()=>no(Error('项目动作暂不可用。'));s.src='/mod-'+key+'.js';document.head.append(s)
  });modules.set(key,req.catch(e=>{modules.delete(key);throw e}))
 }
 return modules.get(key)
}
function parseRig(from){return {scene:clone(from.scene),animations:from.animations}}
function mapClip(raw,src,dest,scale){
 // Both KayKit rigs have the same rest keys, but not the same limb lengths.
 // Preserve the selected source motion including rest-relative local rotations.
 const ret=raw.clone(),inv=new T.Quaternion(),delta=new T.Quaternion();
 for(const track of ret.tracks){
   const [key,property]=track.name.split('.');
   const a=src.getObjectByName(key),b=dest.getObjectByName(key);
   if(!a||!b||!['position','quaternion','scale'].includes(property))throw Error('角色缺少这个动作需要的骨骼。');
   const z=track.values;
   if(property==='quaternion'){
     inv.copy(b.quaternion).multiply(a.quaternion.clone().invert());
     for(let k=0;k<z.length;k+=4)delta.fromArray(z,k).premultiply(inv).normalize().toArray(z,k)
   }else if(property==='position'){
     for(let i=0;i<z.length;i++)z[i]=b.position.getComponent(i%3)+(z[i]-a.position.getComponent(i%3))*scale
   }else for(let i=0;i<z.length;i++)z[i]=b.scale.getComponent(i%3)*z[i]/(a.scale.getComponent(i%3)||1)
 }
 return ret
}
export const rowBy=id=>byId.get(id);
export const sceneSpec=s=>{const row=rowBy(s.id);return row.steps?row.steps[s.step]:row.spec};
export function label(s){
 const row=rowBy(s.id);if(!row)return '未收录';
 if(row.steps)return sceneSpec(s).label;
 return row.qualifier?row.qualifier+' · '+row.name:row.name
}
export function description(s){
 const r=rowBy(s.id);return r.variants?r.variants.labels[s.variant]:data.fonts[s.model]+(isTrial(r,s.model)?' · 试套':'')
}
export const cleanSide=(s)=>{
 const r=rowBy(s?.id);
 if(!r||!r.models.includes(s.model)||!Number.isInteger(s.variant)||!Number.isInteger(s.step)||s.step<0||s.variant<0||s.variant>=(r.variants?.labels.length||1)||s.step>=(r.steps?.length||1))throw Error('这个动作版本暂时无法重现。');
 return sideFor(r,{model:s.model,step:s.step,variant:s.variant})
};
export const stampFor=s=>{
 const r=rowBy(s.id);
 return receiptFor(r,s,data)
};
function release(obj){
 const done=new Set();
 obj.traverse(o=>{
   if(o.isMesh&&o.skeleton&&!done.has(o.skeleton)){o.skeleton.dispose();done.add(o.skeleton)}
   if(!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite)return;
   if(o.geometry&&!done.has(o.geometry)){o.geometry.dispose();done.add(o.geometry)}
   for(const m of [o.material].flat())if(m&&!done.has(m)){
      if(m.map&&m.map.isCanvasTexture)m.map.dispose();
      m.dispose();done.add(m)
   }
 })
}
export async function actor(side,opt={}){
 const s=cleanSide(side),row=rowBy(s.id);
 let root,seek,duration,extra=()=>null,source=()=>null,dispose=()=>{},originHeight;
 if(row.kind==='project'){
   const project=data.projectAssets[row.asset];
   const [program,body]=await Promise.all([script(row.asset),prefab(project.body)]);
   const p=sceneSpec(s),cfg={...p.params};
   if(row.variants?.key==='load_variant')cfg.load_variant=row.variants.values[s.variant];
   const clip=program.compile(p.type,cfg);
   const rt=await program.create({THREE:T,config:clip.config,loadGLB:async k=>{if(k!=='body')throw Error('模型未登记。');return parseRig(body)},input:k=>program.inputs[k]});
   let cursor={time:0,index:0};
   const select=()=>{if(row.variants?.key==='lane'){
      if(typeof rt.showLane!=='function')throw Error('该动作缺少分侧信息。');rt.showLane(s.variant)
   }};
   root=rt.root;duration=clip.duration_seconds;select();
   // A legacy preview grid belongs to the host. Keep only the optional common grid.
   if(row.asset==='player'||row.asset==='player-dagger-charge')root.traverse(o=>{if(o.type==='GridHelper')o.visible=false});
   seek=t=>{cursor=advanceMotion(rt,clip,cursor,t);select()};
   extra=()=>rt.snapshot?.();
   source=()=>({clock:clockStamp(clip,cursor.time),params:cfg,type:p.type,preset:p.id,timeline:clip.timeline??clip.config.timeline??[]});
   dispose=()=>rt.dispose?.();originHeight=2.3;
 }else {
    const input=await prefab(choice(row,s.model).key),native=!isTrial(row,s.model);
    const origin=native?input:await prefab(data.targets[s.model]);root=clone(origin.scene);
    root.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false});
    const raw=Number.isInteger(row.clipIndex)?input.animations[row.clipIndex]:input.animations.find(a=>a.name===row.clip);
    if(!raw)throw Error('找不到原动作。');
    const clip=native?raw:mapClip(raw,input.scene,root,s.model==='medium'?.465:2.15);
    const update=row.family==='local'?()=>{}:costume(root,row,rigFor(s.model)),mixer=new T.AnimationMixer(root),action=mixer.clipAction(clip);
    duration=raw.duration;
    action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
    seek=t=>{action.paused=false;action.enabled=true;mixer.setTime(t);update()};
    dispose=()=>{mixer.stopAllAction();mixer.uncacheRoot(root)};
    originHeight=({medium:2.33,large:4.2,fox:1.75,bird:1.5,ual:1.91})[rigFor(s.model)]||0
 }
 if(!duration||!isFinite(duration))throw Error('动作没有有效时长。');
 let time=-1,dead=false;
 const obj={s,row,root,duration,originHeight,extra,source,get time(){return time},seek(t){
      t=bounds(t,0,duration);if(time===t)return;seek(t);time=t;root.updateMatrixWorld(true)
    },dispose(){
      if(dead)return;dead=true;dispose();release(root);root.removeFromParent()
    }};
 obj.seek(0);
 const pre=window.AWBEVENTS?.[sideKey(s)];
 if(pre?.points&&pre.stamp===stampFor(s)&&!opt.remeasure)fits.set(sideKey(s),pre.points);
 if(!opt.fast&&(!fits.has(sideKey(s))||opt.remeasure)){
   await measure(obj,opt);
   obj.seek(0);
 }
 obj.fit=fits.get(sideKey(s));
 return obj
}
const box0=new T.Box3(),vec0=new T.Vector3();
function measurePoints(obj,buf){
 const {root}=obj;
 root.updateMatrixWorld(true);
 const push=(x,y,z)=>buf.push(x,y,z);
 root.traverseVisible(o=>{
  if((obj.row.id==='beat'||obj.row.arena)){
    let branch=o;while(branch.parent&&branch!==root&&!branch.parent.name.startsWith("Logical lane "))branch=branch.parent;
    if(branch.parent?.name.startsWith("Logical lane ")&&branch===branch.parent.children[0]&&branch.isGroup)return
  }
  if(o.userData?.bladeSubjects?.length)for(const p of o.userData.bladeSubjects){vec0.copy(p).applyMatrix4(o.matrixWorld);push(vec0.x,vec0.y,vec0.z)}
  if(o.isSprite&&o.material?.visible!==false&&o.material?.opacity>.05){
    const pt=new T.Vector3().setFromMatrixPosition(o.matrixWorld);
    const scale=new T.Vector3().setFromMatrixScale(o.matrixWorld);
    const r=Math.min(1,scale.x*.73),h=Math.min(1,scale.y*1.1);
    push(pt.x+r,pt.y+h,pt.z+r);push(pt.x-r,pt.y+h,pt.z-r);push(pt.x-r,pt.y-h,pt.z+r);push(pt.x+r,pt.y-h,pt.z-r);
  }
  // The original charge interruption represents the attacking blade as
  // a line with animated endpoints. Its vertices belong in the shot too.
  if(o.isLine&&obj.row.asset==='player-dagger-charge'&&o.material?.visible!==false){
    const p=o.geometry?.attributes?.position;
    for(let i=0;i<(p?.count||0);i++){
      vec0.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);push(vec0.x,vec0.y,vec0.z)
    }
    return
  }
  if(!o.isMesh||!(o.material?.visible??true)||o.material?.opacity<.018)return;
  const geo=o.geometry;if(!geo?.attributes.position)return;
  // The arena floor is context, never use its edges as the size of the fighter.
  if((obj.row.id==='beat'||obj.row.arena)&&!o.isSkinnedMesh&&!o.isInstancedMesh){
    if(o.parent?.children.some(z=>z.isMesh&&((z.geometry?.parameters?.width??1)*Math.abs(z.scale.x)>10 || z.geometry?.boundingBox&&(z.geometry.boundingBox.max.x-z.geometry.boundingBox.min.x)*Math.abs(z.scale.x)>10)))return;
    if(!geo.boundingBox)geo.computeBoundingBox();
    const box=geo.boundingBox.getSize(vec0).multiply(o.scale);
    if(Math.max(box.x,box.y,box.z)>6)return
  }
  // Dynamic effects reuse a fixed-size vertex buffer. Only the current draw range is visible.
  if(!o.isSkinnedMesh&&!o.isInstancedMesh&&!geo.index&&Number.isFinite(geo.drawRange?.count)){
    const pos=geo.attributes.position,col=geo.attributes.color;
    for(let i=geo.drawRange.start;i<Math.min(geo.drawRange.start+geo.drawRange.count,pos.count);i++){
      if(col?.itemSize===4&&col.getW(i)<.018)continue;
      vec0.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);push(vec0.x,vec0.y,vec0.z)
    }
    return
  }
  if(o.isSkinnedMesh){
    const n=geo.attributes.position.count,step=['player','player-dagger-charge','guardian-heavy-study','player-hammer'].includes(obj.row.asset)?1:obj.row.steps?Math.max(1,Math.floor(n/2400)):Math.max(1,Math.floor(n/320));
    for(let i=0;i<n;i+=step){o.getVertexPosition(i,vec0);vec0.applyMatrix4(o.matrixWorld);push(vec0.x,vec0.y,vec0.z)}
  }else if(o.isInstancedMesh){
    if(o.count===0)return;
    o.computeBoundingBox();box0.copy(o.boundingBox).applyMatrix4(o.matrixWorld);
    if(!box0.isEmpty()){
      const a=box0.min,b=box0.max;
      for(let i=0;i<8;i++)push(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z)
    }
  }else{
    if(!geo.boundingBox)geo.computeBoundingBox();
    const a=geo.boundingBox.min,b=geo.boundingBox.max;if(!Number.isFinite(a.x+b.x))return;
    for(let i=0;i<8;i++){
       vec0.set(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z).applyMatrix4(o.matrixWorld);
       push(vec0.x,vec0.y,vec0.z)
    }
  }
 })
}
const nextTask=()=>new Promise(ok=>setTimeout(ok,0));
export async function measure(obj,opt={}){
 let frames=[],now=performance.now();let events=[];
 const dense=opt.remeasure&&obj.row.kind!=='proxy';
 const directions=obj.row.section==='定格姿势'?poseSamples:obj.row.kind==='proxy'?rigSamples:samples;
 // Imported clips can begin and end in the same pose but travel through
 // large arcs between them. Sample by duration, not a fixed frame count.
 const count=dense?Math.ceil(obj.duration*120):obj.row.kind==='proxy'?Math.max(48,Math.ceil(obj.duration*48)):obj.row.kind==='project'?44:41;
 for(let i=0;i<=count;i++){
   const t=dense?Math.min(obj.duration,i/120):obj.duration*i/count;obj.seek(t);
   const buf=[];measurePoints(obj,buf);
   const chunk=coarse(buf,directions);
   frames.push(...chunk);
   if(!opt.sync&&performance.now()-now>24){await nextTask();now=performance.now();if(opt.abort?.()){obj.dispose();throw Error('view changed')}}
 }
 const fit=new Float32Array(coarse(frames,directions));
 if(!frames.length||!fit.every(Number.isFinite))throw Error('模型取景暂不可用。');
 fits.set(sideKey(obj.s),fit);obj.fit=fit;return fit
}
// Retain extrema in fixed directions. Repeat sampling only when a different motion or rig is selected.
function coarse(points,directions){
 const res=[],picked=new Set();
 for(const a of directions){
  let max=-Infinity,j=0;
  for(let i=0;i<points.length;i+=3){
    const x=points[i]*a[0]+points[i+1]*a[1]+points[i+2]*a[2];if(x>max){max=x;j=i}
  }
  if(max>-Infinity&&!picked.has(j)){picked.add(j);res.push(points[j],points[j+1],points[j+2])}
 }
 return res
}
const samples=Array.from({length:82},(_,i)=>{
  const p=i<2?(i?1:-1)*Math.PI/2:(Math.floor((i-2)/16)-2)*.51,az=(i-2)%16*Math.PI/8;
  return [Math.sin(az)*Math.cos(p),Math.sin(p),Math.cos(az)*Math.cos(p)]
});
// Protect horizontal arm sweeps and raised props close to the ground plane.
for(const a of [7,12,65,78,83]){
 const p=a*Math.PI/180;
 for(let i=0;i<8;i++){
   const yaw=Math.PI*i/4;const u=[Math.sin(yaw)*Math.cos(p),Math.sin(p),Math.cos(yaw)*Math.cos(p)];
   samples.push(u,u.map(v=>-v))
 }
}
// Poses that hardly move have no sweep to protect the silhouette between
// adjacent sampled directions. The extra support planes keep a diagonal
// view of a raised head or handle as safe as the front/side views.
const rigSamples=samples.concat(Array.from({length:72},(_,i)=>{
  const a=i*Math.PI/36;return [Math.sin(a),0,Math.cos(a)]
}));
const poseSamples=samples.slice();
for(let j=-8;j<=8;j++){
 const elevation=j*Math.PI/18;
 for(let i=0;i<72;i++){
   const yaw=i*Math.PI/36;
   poseSamples.push([Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)])
 }
}
const lights=()=>{
 const fill=new T.HemisphereLight(0xfffefe,0xc0d2d8,1.66);
 const sun=new T.DirectionalLight(0xfff0d7,1.95);sun.position.set(-4,7,6);
 const rim=new T.DirectionalLight(0xe2f1ff,2.0);rim.position.set(3,4,-6);
 const front=new T.DirectionalLight(0xe0f1ff,.46);front.position.set(3,1,4);
 return [fill,sun,rim,front]
};
let device,cam,scene,dead=false;
function init(){
 if(device&&!dead)return;
 const canvas=document.createElement('canvas');
 device=new T.WebGLRenderer({canvas,alpha:true,antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true});
 dead=false;device.setClearColor(0x000000,0);device.setPixelRatio(1);
 scene=new T.Scene();scene.add(...lights());cam=new T.OrthographicCamera(-1,1,1,-1,.01,1000);
}
export function cameraFor(s){let r=rowBy(s.id);return {yaw:r.id==='beat'?82:r.yaw||35,pitch:r.id==='beat'?24:12,zoom:1,x:0,y:0}}
const d2r=Math.PI/180;
export function extents(points,c){
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const sn=Math.sin(c.yaw*d2r),cs=Math.cos(c.yaw*d2r),si=Math.sin(c.pitch*d2r),co=Math.cos(c.pitch*d2r);
 for(let i=0;i<points.length;i+=3){
   const x=cs*points[i]-sn*points[i+2], y=-sn*si*points[i]+co*points[i+1]-cs*si*points[i+2];
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)
 }
 return {width:maxX-minX,height:maxY-minY,x:(minX+maxX)/2,y:(minY+maxY)/2,maxX,minX,maxY,minY}
}
export function projected(obj,c,w,h,mode){
 let ps=obj.fit;
 if(mode==='poster'||!ps){ps=[];measurePoints(obj,ps)}
 const ext=extents(ps,c);
 const pad=mode==='poster'?1.18:obj.row.kind==='proxy'?1.17:mode==='hover'?1.15:1.145;
 const height=Math.max(ext.width*h/w,ext.height,0.01)*pad/(c.zoom||1);
 return {ext,height}
}
export function render(obj,canvas,view,opts={}){
 init();
 const c=view||cameraFor(obj.s);
 let w=canvas.width,h=canvas.height;if(!w||!h)return;
 const mode=opts.mode||'main';
 const {ext,height}=projected(obj,c,w,h,mode);
 const fullH=opts.height||height,fullW=fullH*w/h;
 const cx=(opts.center?.x??ext.x)+(c.x||0)*fullW,cy=(opts.center?.y??ext.y)+(c.y||0)*fullH;
 if(!Number.isFinite(cx+cy+fullW+fullH))throw Error('无法计算画面。');
 const az=c.yaw*d2r,el=c.pitch*d2r;
 cam.position.set(200*Math.sin(az)*Math.cos(el),200*Math.sin(el),200*Math.cos(az)*Math.cos(el));
 cam.lookAt(0,0,0);cam.left=cx-fullW/2;cam.right=cx+fullW/2;cam.top=cy+fullH/2;cam.bottom=cy-fullH/2;
 cam.updateProjectionMatrix();cam.updateMatrixWorld();
 // Transparent silhouettes over contact shadows can resolve differently on
 // successive MSAA draws, even with the exact same pose. Take four samples
 // per output pixel in a single-sample surface. The player already caps
 // each viewport at 1.48 MP. Keep large posters and unusual shapes bounded.
 const scale=Math.min(2,Math.sqrt(6e6/(w*h)),device.capabilities.maxTextureSize/Math.max(w,h));
 const sw=Math.max(1,Math.floor(w*scale)),sh=Math.max(1,Math.floor(h*scale));
 if(device.domElement.width!==sw||device.domElement.height!==sh)device.setSize(sw,sh,false);
 scene.add(obj.root);device.render(scene,cam);scene.remove(obj.root);
 const ctx=canvas.getContext('2d',{alpha:false}),[bg,low,ink]=tone(obj.row);
 const grad=ctx.createLinearGradient(0,0,w*.35,h);
 grad.addColorStop(0,opts.neutral?'#f1f4f4':bg);grad.addColorStop(1,opts.neutral?'#e0e7e9':low);
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 const conv=n=>{const pt=n.clone().project(cam);return [(pt.x*.5+.5)*w,(.5-pt.y*.5)*h]};
 const base=obj.originHeight||Math.max(.01,(ext.height||1));
 const x0=new T.Vector3(),name=rigFor(obj.s.model);
 if(obj.row.kind==='project'){
    let feet=0;obj.root.traverseVisible(o=>{if((o.name==='LeftFoot'||o.name==='RightFoot')&&feet<2){
       x0.add(new T.Vector3().setFromMatrixPosition(o.matrixWorld));feet++
    }});
    if(feet){x0.multiplyScalar(1/feet);x0.y=0}
    else{const snap=obj.extra(),tv=(snap?.lanes?.[obj.s.variant]||snap)?.travel_vector;if(tv)x0.set(tv[0]||0,0,tv[2]||0)}
 }else{
    const pelvis=obj.root.getObjectByName(name==='ual'?'pelvis':name==='proxy'?'mixamorig_Hips':'hips');
    if(pelvis){pelvis.getWorldPosition(x0);x0.y=0}
 }
 const [a,b]=conv(x0),u=h/fullH;
 if(opts.grid){
   ctx.save();ctx.globalAlpha=.115;ctx.strokeStyle=ink;ctx.lineWidth=Math.max(.65,w/1300);
   const unit=base*.3;ctx.beginPath();
   for(let n=-20;n<=20;n++){
     ctx.moveTo(...conv(new T.Vector3(n*unit,0,-20*unit)));ctx.lineTo(...conv(new T.Vector3(n*unit,0,20*unit)));
     ctx.moveTo(...conv(new T.Vector3(-20*unit,0,unit*n)));ctx.lineTo(...conv(new T.Vector3(20*unit,0,unit*n)))
   }
   ctx.stroke();ctx.restore()
 }
 const radius=Math.min(w*.44,base*u*((name==='fox'||name==='bird')?.68:.395));
 ctx.save();ctx.translate(a,b);ctx.scale(1,Math.max(.085,Math.sin(Math.abs(el))));
 const shade=ctx.createRadialGradient(0,0,0,0,0,Math.max(1,radius));
 shade.addColorStop(0,'#22343b56');shade.addColorStop(.5,'#26374028');shade.addColorStop(.84,'#2233410c');shade.addColorStop(1,'#26374000');
 // Keep the contact shadow soft and out of the frame edges on low poses.
  const edge=Math.min(a,w-a,b,h-b);
  ctx.globalAlpha=bounds((edge-3)/Math.max(1,radius*Math.max(.085,Math.sin(Math.abs(el)))),0,1);
  ctx.fillStyle=shade;ctx.fillRect(-radius,-radius,2*radius,2*radius);
 ctx.restore();
 ctx.drawImage(device.domElement,0,0,w,h);
 return {ext,fullH,fullW,cx,cy}
}
export const disposeGraphics=()=>{device?.dispose();device=null};
export function resize(canvas,w,h,dpr=1){
 const a=Math.max(1,Math.round(w*dpr)),b=Math.max(1,Math.round(h*dpr));
 if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b
}
