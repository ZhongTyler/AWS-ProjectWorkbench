import {rowBy,stampFor,sideFor,cleanSide} from './render.js';
import {toast} from './ui.js';
export let me=window.AWBME;
let chain=Promise.resolve(),pending=0;
export const ref=id=>{const r=rowBy(id);return r&&{id,name:r.name,key:r.ref||[r.asset,r.preset].join('/'),hash:r.signature,stamp:stampFor(sideFor(r)),members:r.group||[],...(r.originals?.[id]?{sourceDigest:r.originals[id]}:{})}};
export const matches=t=>{const r=t&&rowBy(t.id);return !!(r&&r.signature===t.hash&&(r.ref||[r.asset,r.preset].join('/'))===t.key)};
export function compatible(id,selection){
 if(!selection)return true;
 try{return selection.id===id&&stampFor(cleanSide(selection))===selection.stamp}catch{return false}
}
export function unavailable(id,k='picked'){
 if(!rowBy(id))return true;
 const q=me.selections?.[k]?.[id];if(q)return !compatible(id,q);
 const v=me.versions?.[id];return !!v&&!matches(v)
}
export async function fetchProfile(){
 const r=await fetch('/me',{cache:'no-store',signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('连接中断，请重新打开 AnimationWB。');return await r.json()
}
function announce(){window.dispatchEvent(new CustomEvent('profile'))}
export async function refresh(){
 if(pending)return;
 try{const b=await fetchProfile();if(!pending&&b.rev>me.rev){me=b;announce()}}catch{}
}
export function change(mutator){
 pending++;
 const update=async()=>{
   try{
    for(let i=0;i<4;i++){
      const b=structuredClone(me);
      const proposal=mutator(b);if(proposal===false){announce();return true}
      b.versions||={};
      for(const id of [...b.picked,...b.stars])if(!b.versions[id])b.versions[id]=ref(id);
      const resp=await fetch('/me',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b),signal:AbortSignal.timeout(7000)});
      if(resp.ok){me=await resp.json();announce();return true}
      if(resp.status===409){me=await fetchProfile();continue}
      throw Error('保存失败，请检查工作台连接。')
    }
    throw Error('其他页面也在修改，请核对后再试。')
   }catch(err){
     await fetchProfile().then(t=>me=t).catch(()=>{});announce();toast(err.message.includes('其他页面')?err.message:'未能确认保存，请检查工作台连接后再试。',4500);return false
   }finally{pending--}
 };
 chain=chain.then(update,update);return chain
}
export function selected(id,k='picked',fixed){
 const r=rowBy(id);const sel=fixed||me.selections?.[k]?.[id];
 if(!sel||sel.id!==id)return sideFor(r);
 try{const s=cleanSide(sel);if(sel.stamp===stampFor(s))return s}catch{}
 return sideFor(r)
}
export function holdSide(s){return {...s,stamp:stampFor(s)}}
export function setItem(k,id,add,side){
 return change(b=>{
   const arr=b[k];if(arr.includes(id)===add)return false;
   b.selections||={};b.selections[k]||={};
   if(add){arr.push(id);b.selections[k][id]=holdSide(side||sideFor(rowBy(id)));b.versions||={};b.versions[id]=ref(id)}
   else {b[k]=arr.filter(t=>t!==id);delete b.selections[k][id]}
 })
}
export function removeEntry(k,id){return change(b=>{b[k]=b[k].filter(t=>t.id!==id)})}
export const settled=()=>chain;
