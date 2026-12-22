import {T} from './pilot-text.js';
export {T};
export const $=(q,el=document)=>el.querySelector(q);
export const $$=(q,el=document)=>Array.from(el.querySelectorAll(q));
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 back:'M19 12H5m6 6-6-6 6-6',go:'M5 12h14m-6-6 6 6-6 6',chev:'m9 5 7 7-7 7',
 book:'M12 6C8 3 4 4 2 4v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4 0-7 0-10 2v14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 timer:'M5 5a9 9 0 1 1-2 9M3 3v5h5M12 7v6l3 2',
 refresh:'M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6',
 play:'M6 4 20 12 6 20Z',pause:'M7 5v14M17 5v14',step:'M5 5 16 12 5 19ZM19 5v14',prev:'M19 5 8 12l11 7ZM5 5v14',
 maximize:'M8 3H3v5m13-5h5v5m0 8v5h-5m-8 0H3v-5',
 reset:'M5 5 2 8m0-6v6h6M3 8a9 9 0 1 1 0 9',
 fit:'M8 8H3m5 0V3m8 5h5m-5 0V3M8 16H3m5 0v5m8-5h5m-5 0v5',
 compare:'M3 5h18v14H3zm9-3v20',link:'m10 14 4-4m-5 0 5-5a4 4 0 0 1 6 6l-4 4m-1-1-5 5a4 4 0 0 1-6-6l4-4',
 bookmark:'M6 3h12v18l-6-4-6 4Z',close:'M5 5l14 14M19 5 5 19',
 sliders:'M4 6h4m4 0h8M8 4h4v4H8zM4 17h11m4 0h1m-5-2h4v4h-4z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
 note:'M15 4H4v16h16V9m-9 4 1-4 7-7 3 3-7 7-4 1ZM8 16h8',file:'M5 3h10l4 4v14H5zM14 3v6h5M9 13h6m-6 4h6',
 dot:'M12 4a8 8 0 1 1-.01 0M12 10a2 2 0 1 1-.01 0',
 box:'m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10',
 search:'M10 3a7 7 0 1 0 .01 0m5 12 6 6',plus:'M5 12h14M12 5v14',
 check:'m4 12 5 5L20 6',move:'M3 12h18m-4-4 4 4-4 4m-10 0-4-4 4-4',
 list:'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
 panel:'M3 4h18v16H3zm7 0v16M6 8h1m-1 4h1',
 spark:'m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z',
 mark:'m3 22 5-8-1-3 6-6 9-3-3 9-6 6-3-1-7 6Zm6-7 8-8',
 wind:'M3 8h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 1-2 2M5 16h7a3 3 0 1 1-3 3',
 more:'M4 12h1m6.5 0h1m6.5 0h1'
};
export const ico=(id,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['play','step','prev'].includes(id)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(['pause','more'].includes(id)?3:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[id]||paths.file)+'"/></svg>';
export function labels(){
 for(const el of $$('[data-t]'))el.textContent=T[el.dataset.t];
 for(const el of $$('[data-icon]'))el.insertAdjacentHTML('afterbegin',ico(el.dataset.icon));
 for(const el of $$('[data-hint]')){el.title=el.ariaLabel=T[el.dataset.hint];}
}
export async function request(path,data){
 const res=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
 const value=await res.json();if(!res.ok)throw Object.assign(Error(value.error||T.reload),{status:res.status});return value;
}
export const get=(read)=>request('/api/pilot?read='+read);
const inflight=new Map();
export async function send(action,data){
 const key=JSON.stringify([action,data]);
 const token=inflight.get(key)??crypto.randomUUID();inflight.set(key,token);
 const res=await request('/api/pilot',{action,...data,request:token});inflight.delete(key);return res;
}
export function saveFile(name,data){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type:typeof data==='string'?'text/plain':'application/json'}));a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),8000);
}
export const dateText=t=>t?new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
export function safe(fn,error){
 let busy=false;
 return async(...args)=>{
  if(busy)return;
  busy=true;
  try{await fn(...args);}catch(e){error(e.message||T.retry);}finally{busy=false;}
 };
}
export const nid=()=>crypto.randomUUID();
export const activate=(node,yes)=>{node.classList.toggle('active',yes);node.setAttribute('aria-pressed',String(yes));};
export function downloadObservation(item){
 const value=JSON.parse(item.note);
 saveFile('observation-'+item.id.slice(-8)+'-v'+item.rev+'.json',{...value,id:item.id,rev:item.rev});
}
export function dateTag(row){return esc(dateText(JSON.parse(row.note).updated||JSON.parse(row.note).created));}
