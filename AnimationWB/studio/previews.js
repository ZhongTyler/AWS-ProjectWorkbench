import {actor,sideFor,rowBy,render,resize,cameraFor,tone} from './render.js';
import {motion,$,$$,icon,esc} from './ui.js';

const pictures=new Map(),queue=new Set();
let preview=null,frame=0,hoverDelay,ticket=0,loading=false;
export function poster(r,cls='',extra='',side=null){
 const alternate=side&&r.models.includes(side.model)&&side.model!==r.family;
 const other=r.kind==='project'&&side&&(side.step||side.variant!==(r.start||0));
 const base=other?'alt_'+r.id+'_'+side.variant+'_'+side.step:(alternate?(r.nativeRigs?.[side.model]?'native_':'trial_'):'')+r.id;
 const hint=tone(r)[0],src=pictures.get(r.id);
 return '<span class="poster '+cls+'" style="--card:'+hint+'" data-poster="'+r.id+'" data-model="'+(alternate?side.model:r.family)+'" data-variant="'+(side?.variant??r.start??0)+'" data-step="'+(side?.step||0)+'">'+
    (src?'<img src="'+src+'" alt="" draggable="false" loading="lazy">':'<i class="spin" aria-label="准备预览"></i>')+
    extra+'</span>'
}
const io=new IntersectionObserver(recs=>{
 for(const row of recs)if(row.isIntersecting)queue.add(row.target);else queue.delete(row.target);
 void next()
},{rootMargin:'160px 0px'});
// Restricted frames are created in this tab alone. No upload and no preview files.
async function next(){
 if(loading||!queue.size)return;
 const n=queue.keys().next().value;
 queue.delete(n);
 if(!n.isConnected){next();return}
 loading=true;
 const id=n.dataset.poster;let a;
 try{
   if(!pictures.has(id)){
    const r=rowBy(id);a=await actor(sideFor(r),{fast:true});a.seek(a.duration*r.pose);
    const c=document.createElement('canvas');resize(c,520,394);render(a,c,cameraFor(a.s),{mode:'poster'});
    pictures.set(id,c.toDataURL('image/webp',.9));if(pictures.size>64)pictures.delete(pictures.keys().next().value)
   }
   for(const t of $$('[data-poster="'+id+'"]')){
    if($('img',t))continue;$('.spin',t)?.remove();t.insertAdjacentHTML('afterbegin','<img alt="" src="'+pictures.get(id)+'" draggable="false">')
   }
 }catch(err){$('.spin',n)?.remove();n.insertAdjacentHTML('afterbegin','<span class="faint" role="status">预览暂不可用</span>')}
 finally{a?.dispose();loading=false;requestAnimationFrame(next)}
}
export function refreshPosters(){
 io.disconnect();queue.clear();
 for(const n of $$('[data-poster]'))if($('.spin',n))io.observe(n)
}
export function stopPreview(){
 ++ticket;clearTimeout(hoverDelay);cancelAnimationFrame(frame);
 if(preview){
   preview.holder?.classList.remove('moving');preview.a?.dispose();preview.canvas?.remove();preview=null
 }
}
export function startPreview(el){
 if(!motion()||!el?.isConnected||preview?.el===el)return;
 stopPreview();
 const stamp=++ticket;
 hoverDelay=setTimeout(async()=>{
   let a;
   const holder=$('.poster',el),id=holder?.dataset.poster;
   if(!holder?.isConnected||!id)return;
   const row=rowBy(id);
   try{
    a=await actor(sideFor(row,{model:holder.dataset.model,variant:+holder.dataset.variant,step:+holder.dataset.step}),{abort:()=>ticket!==stamp});
    if(stamp!==ticket||!el.isConnected){a.dispose();return}
    const canvas=document.createElement('canvas');const view=cameraFor(a.s);
    resize(canvas,holder.clientWidth,holder.clientHeight,Math.min(1.65,devicePixelRatio));
    preview={a,el,holder,canvas};holder.appendChild(canvas);canvas.setAttribute('aria-hidden','true');
    let phase=0,prev=performance.now();
    const loop=t=>{
      if(!holder.isConnected||document.hidden||stamp!==ticket){stopPreview();return}
      const dt=Math.min(.2,(t-prev)/1000);
      if(dt>=1/36||phase===0){
       prev=t;phase=(phase+Math.max(.001,dt))%a.duration;a.seek(Math.floor(phase*120)/120);
       render(a,canvas,view,{mode:'hover'});holder.classList.add('moving')
      }
      frame=requestAnimationFrame(loop)
    };
    frame=requestAnimationFrame(loop)
   }catch{a?.dispose();holder.classList.remove('moving')}
 },145)
}
export function wirePreviews(){
 document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const c=e.target.closest('.motion-card');if(c&&!c.contains(e.relatedTarget))startPreview(c)});
 document.addEventListener('pointerout',e=>{const c=e.target.closest('.motion-card');if(c&&!c.contains(e.relatedTarget))stopPreview()});
 document.addEventListener('focusin',e=>{if(e.target.matches('.motion-card .open-card:focus-visible'))startPreview(e.target.closest('.motion-card'))});
 document.addEventListener('focusout',e=>{if(e.target.matches('.open-card'))stopPreview()});
 window.addEventListener('blur',stopPreview);
 document.addEventListener('scroll',()=>{if(preview?.holder){const t=preview.holder.getBoundingClientRect();if(t.bottom<0||t.top>innerHeight)stopPreview()}},{capture:true,passive:true});
}
