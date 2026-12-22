// Project exports always describe one selected actor. A second comparison that
// belongs to the project itself is replayed by its own compiler, never copied
// from an unrelated reference window.
import {actor,rowBy,sceneSpec,stampFor,description,label} from './render.js';
import {observationView} from './binding.mjs';
import {precise} from './player.js';
import {meta} from './find.js';

export async function identify(snapshot){
 const bytes=new TextEncoder().encode(JSON.stringify(snapshot));
 const id=await crypto.subtle.digest('SHA-256',bytes);
 const digest=Array.from(new Uint8Array(id),n=>n.toString(16).padStart(2,'0')).join('');
 let engine=(navigator.userAgent.match(/(?:Chrome|Firefox|Safari)\/[0-9.]+/g)||['browser'])[0];
 try{
   const brands=(await navigator.userAgentData.getHighEntropyValues(['fullVersionList'])).fullVersionList;
   const app=brands.find(v=>/^(Google Chrome|Microsoft Edge)$/.test(v.brand));
   if(app)engine=app.brand+'/'+app.version
 }catch{}
 return {digest,engine}
}
export async function capture(note){
 const p=note.pose,s=p.sides[0],r=rowBy(s.id);
 if(r?.inProject&&precise(p)&&note.project===window.AWB.title){
   return {kind:'glb',id:r.id,signature:r.signature,clip:r.clip,pose:p,clock:{tick:Math.round(p.time*120)}};
 }
 if(!precise(p)||r?.kind!=='project'||note.project!=='雾港信号')throw Error('stale');
 const active=await actor(s,{sync:true});
 try{
   active.seek(p.time);
   const state=active.source(),def=window.AWB.projectAssets[r.asset],clip=sceneSpec(s);
   const compiled=window.animRuntimes[r.asset].compile(clip.type,state.params);
   const snapshot=active.extra();
   if(note.recording&&(await identify(snapshot)).digest!==note.recording.digest)throw Error('Original posture differs');
   const side=r.variants?.key==='lane'?(s.variant?'right':'left'):null;
   if(side&&snapshot.lanes?.length!==2)throw Error('lane');
   if(state.clock.tick!==p.sources[0].clock.clock.tick||!snapshot||!def.files)throw Error('clock');
   // Older hammer drafts use a load-variant override; do not claim a preset
   // when its registered settings differ from the actual selected take.
   const fixed=r.variants?.key==='load_variant'&&clip.params.load_variant!==state.params.load_variant;
   return {format:'project-motion-observation-v1',asset_id:r.asset,binding:r.signature,revision:r.revision,files:def.files,
     type:clip.type,params:compiled.parameters,compiled,...(!fixed?{clip:clip.id}:{}),...(side?{lane:side}:{}),
     clock:state.clock,time:p.time,rate:p.rate,...observationView(p.camera),snapshot}
 }finally{active.dispose()}
}
async function exportFile(body){
 const req=await fetch('/transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 if(!req.ok)throw Error('transfer');
 const receipt=await req.json();
 return receipt.file
}
export async function projectNote(n){
 const scene=await capture(n),text=[n.project+' · '+n.caption,'第 '+scene.clock.tick+' 步（'+n.pose.time.toFixed(6)+' 秒）',n.text].join('\n');
 const file=await exportFile({kind:'observation',id:n.id,scene});
 return text+'\n动作现场　'+file
}
export async function picks(d){
 const file=await exportFile({kind:'selection',refs:d.refs,dest:d.dest,role:d.role,wish:d.wish,use:d.use});
 return d.text+'\n交接清单　'+file
}
