import {esc,$,$$,icon,time} from './ui.js';
import {search,emptyFilter,weapons,models} from './find.js';
import {poster,refreshPosters} from './previews.js';

const mounts=new WeakMap();
// Keep the original list in memory. Only turn the visible batches into controls.
// The real button also lets keyboard users advance without scrolling.
export function present(root,items,draw,{anchor='',batch=48,horizontal=false}={}){
 mounts.get(root)?.();
 root.replaceChildren();
 let index=0,active=true;
 const next=document.createElement('button');
 next.className='more-items';next.textContent='继续浏览';next.type='button';
 const io=new IntersectionObserver(entries=>{
   if(active&&next.isConnected&&entries.some(e=>e.isIntersecting))grow()
 },{rootMargin:horizontal?'0px 220px':'400px 0px'});
 const stop=()=>{active=false;io.disconnect()};
 mounts.set(root,stop);
 function grow(to=index+batch){
   if(!active||!root.isConnected)return stop();
   io.disconnect();
   const n=Math.min(items.length,to),focus=next===document.activeElement,old=root.children.length-Number(next.isConnected);
   next.remove();
   root.insertAdjacentHTML('beforeend',items.slice(index,n).map(draw).join(''));
   index=n;
   if(index<items.length){root.append(next);io.observe(next)}else stop();
   if(focus){
     let child=root.children[old];
     (child.matches('button')?child:$('button',child))?.focus({preventScroll:true})
   }
   refreshPosters()
 }
 next.addEventListener('click',e=>{e.stopPropagation();grow()});
 const target=anchor?items.findIndex(it=>(it.r||it).id===anchor):-1;
 grow(Math.max(batch,target+1+Math.floor(batch*.45)));
 return id=>{
   const i=items.findIndex(it=>(it.r||it).id===id);
   if(i>=index)grow(i+batch);
 }
}

export function picker(app,modal,close){
 const {state}=app,filter=state.projectFilter;
 const who=filter.person==='hero'?filter.weapon:models[filter.person];
 const rows=app.projectRows(true),scope=new Set(rows.map(r=>r.id));
 const all=app.projectLibrary;
 const fields={...emptyFilter(),weapon:filter.weapon?[filter.weapon]:[]};
 const title='全部项目动作';
 modal('motion-picker',title,app.searchbox('查找招式、变化或命中时刻','','project-search')+'<div id="motion-list"></div>','medium',{focus:'[data-key="project-search"]'});
 const box=$('#motion-list'),query=$('[data-key="project-search"]'),reset=$('.clear',query.parentElement);
 const last=state.picker?.id===state.current?state.picker:null;
 let results=[];
 function draw(restore=false){
   const val=query.value.trim();
   reset.hidden=!query.value;
   // Lead with the current weapon, but never silently lose another actor's
   // hit. A motion available for several weapons is represented only once.
   const local=search(rows,{...fields,q:val},[],true);
   const presentHere=new Set(local.map(h=>h.r.id));
   const more=search(all,{...emptyFilter(),q:val},[],true).filter(h=>!presentHere.has(h.r.id));
   const category=q=>q.r.family==='guard'?models.guard:q.r.steps?weapons[Math.floor(q.side.step/8)]:q.r.weapon;
   const nearby=q=>scope.has(q.r.id)&&category(q)===who;
   const byPack=(x,y)=>category(x).localeCompare(category(y),'zh-CN')||x.r.pack.localeCompare(y.r.pack,'zh-CN');
   results=val?[...local,...more].sort((x,y)=>y.rank-x.rank||Number(nearby(y))-Number(nearby(x))):[...local,...more.sort(byPack)];
   const ids=new Map(results.map((r,i)=>[r,i]));
   const group=q=>{
     const k=category(q),pack=q.r.pack;
     return pack.includes(k)||q.r.family==='guard'?pack:k+' · '+pack
   };
   const result=q=>{
     const {r,side,moment}=q,i=ids.get(q);
     const small=moment?moment.label+' '+time(moment.at)+' 秒':r.section;
     const head=val||i>0&&group(q)===group(results[i-1])?'':'<h3>'+esc(group(q))+'</h3>';
     return head+'<button type="button" class="catalog-item" data-pick="'+esc(r.id)+'" aria-pressed="'+(state.current===r.id)+'">'+poster(r,'micro','',side)+
        '<span class="split-copy"><strong>'+esc(r.name)+'</strong><small>'+esc((val?group(q)+' · ':'')+small)+'</small></span></button>'
   };
   present(box,results,result,{anchor:restore?state.current:'',batch:36});
   if(!results.length)box.innerHTML='<p class="muted">没找到这个动作。换个词试试。</p>';
   box.scrollTop=0
 }
 if(last)query.value=last.q;
 draw(true);
 const current=$('[aria-pressed="true"]',box);
 if(last)box.scrollTop=last.top;
 if(current){
   const card=current.getBoundingClientRect(),limit=box.getBoundingClientRect();
   if(card.top<limit.top||card.bottom>limit.bottom)current.scrollIntoView({block:'nearest'})
 }
 function choose(hit){
    if(!hit)return;
    state.picker={q:query.value,top:box.scrollTop,id:hit.r.id};
    close();app.pickProject(hit)
 }
 box.addEventListener('click',e=>{const n=e.target.closest('[data-pick]');if(n&&box.contains(n))choose(results.find(hit=>hit.r.id===n.dataset.pick))});
 reset.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();query.value='';draw();query.focus()});
 query.addEventListener('compositionend',draw);
 query.addEventListener('input',e=>{if(!e.isComposing)draw()});
 query.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();choose(results[0])}})
}
