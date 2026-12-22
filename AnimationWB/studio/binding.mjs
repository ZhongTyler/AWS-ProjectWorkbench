// Shared by the viewer, personal workspace and handoff endpoint. A native
// clip on the other rig is a distinct original, not a fitted approximation.
export const rigFor=model=>model.replace(/-native$/,'');
export const preferred=(r,model)=>r.nativeRigs?.[model+'-native']?model+'-native':model;
export const counterpart=(r,model)=>r.nativeRigs?.[model];
export const isTrial=(r,model)=>model!==r.family&&!counterpart(r,model);
// The legacy camera needs a direction vector. Exact orbit and zoom
// remain in handoff.camera and annotation coordinates in handoff.point.
export function observationView(c){
 const {yaw,pitch,x,y,zoom}=c;
 if(![yaw,pitch,x,y,zoom].every(Number.isFinite)||Math.abs(yaw)>360||pitch < -90||pitch>90||zoom<=0||zoom>30||Math.abs(x)>1||Math.abs(y)>1)throw Error('Invalid viewpoint');
 const a=yaw*Math.PI/180,el=pitch*Math.PI/180,az=(yaw%360+360)%360;
 const position=[5*Math.sin(a)*Math.cos(el),1.5+5*Math.sin(el),5*Math.cos(a)*Math.cos(el)];
 return {view:az===90?'side':az===0?'front':'combat',camera:{position,target:[0,1.5,0]}}
}
export function choice(r,model){
 const n=counterpart(r,model);
 return n||{id:r.ref,hash:r.signature,key:r.key,duration:r.duration}
}
export function receiptFor(r,s,catalog){
 const src=choice(r,s.model);
 const clip=r.clip||(r.steps?.[s.step]||r.spec).id;
 return [src.id||r.asset,src.hash,clip,s.model,isTrial(r,s.model)?catalog.targets[s.model]:'orig',
   s.variant,catalog.projectAssets[r.asset]?.code||'glb','fitting-02'].join('/')
}
export const sideFor=(row,o={})=>({id:row.id,model:row.family,variant:row.start||0,step:0,...o});
export const sideKey=s=>[s.id,s.model,s.variant,s.step].join('_');

// A changed representative may be inspected, never silently substituted.
// A matching display name, duration or group count is insufficient evidence.
export function currentGroup(rows,prior){
 if(typeof prior?.id!=='string'||prior.id!==prior.key||!prior.id.startsWith('mixamo-')||
    typeof prior.sourceDigest!=='string'||!/^[a-f0-9]{64}$/.test(prior.sourceDigest)||!Array.isArray(prior.members)||!prior.members.includes(prior.id))return null;
 const candidates=rows.filter(r=>r.kind==='proxy'&&r.group?.includes(prior.id)&&r.originals?.[prior.id]===prior.sourceDigest);
 return candidates.length===1?candidates[0]:null
}
