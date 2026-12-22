import {$,$$,esc as e,ico as i,get,request,send} from './pilot-common.js';
import {outbound} from './pilot-brief.js';
import {notebook,clip,ref} from './pilot-topics.js';
import {companion} from './pilot-companion.js';
import {shelf} from './pilot-shelf.js';
import {notes} from './pilot-notes.js';
import {workshop} from './pilot-workshop.js';
import {L} from './pilot-language.js';
import {art,logo} from './pilot-art.js';
const store=(name,value)=>value===undefined?sessionStorage.removeItem(name):sessionStorage.setItem(name,JSON.stringify(value));
const read=(name,fallback={})=>{try{return JSON.parse(sessionStorage.getItem(name)??'null')??fallback;}catch{return fallback;}};
const vkey='ideas:picked';
export function ideas(ctx){
 const {source,handle,report,go,redraw,error}=ctx;
 const shared=outbound(ctx);
 const clearTip=()=>{const el=$('#notice');if(el&&!el.classList.contains('error'))el.hidden=true;};
 document.addEventListener('pointerdown',clearTip,true);
 document.addEventListener('keydown',clearTip,true);
 let data,mode='library',serial=0;
 const selected=new Set(read(vkey,[]));
 const assigned=id=>data?.entries.get(id);
 const list=()=>[...selected].map(assigned).filter(Boolean);
 const remote=id=>request('/api/record?'+new URLSearchParams({id:'session:'+id}));
 function pick(x,on){
  if(on){
   if(selected.has(x.id))return true;
   if(selected.size>=4){error('一次最多比较四条灵感。');return false;}
   if(list().some(row=>row.root===x.root)){error('同一条灵感只选一个版本。要并列比较，请先另开一个方向。');return false;}
   selected.add(x.id);
  }else selected.delete(x.id);
  store(vkey,[...selected]);return true;
 }
 function replace(rows){selected.clear();for(const x of rows)selected.add(x.id);store(vkey,[...selected]);}
 function starButton(id){
  const on=data.stars(id),hint=on?L.unpick:L.pick;
  return '<button class="bsIcon bsStar" title="'+hint+'" aria-label="'+hint+'" aria-pressed="'+on+'" data-star="'+e(id)+'">'+i('bookmark',19)+'</button>';
 }
 function bindStars(box,after){
  for(const b of $$('[data-star]',box))b.onclick=handle(async()=>{
   const id=b.dataset.star,old=data.star.get(id),active=!data.stars(id);
   const r=await send('star',{...(id.startsWith('bs-')?{session:id}:{ref:ref(assigned(id))}),expected:old?.rev??0,active});
   data.star.set(id,{...r,data:{active}});
   if(b.isConnected)after(id,active);
  });
 }
 function seeds(){
  const entries=data.results.filter(x=>x.rev).sort((a,b)=>Number(data.stars(b.id))-Number(data.stars(a.id))).slice(0,3);
  if(!entries.length)return '';
  return '<section class="bsSeeds"><div class="bsIndexTop"><h2>从已有讨论中找灵感</h2>'+ctx.nav('library','全部讨论','chev','class="ref"')+'</div><div class="bsSamplesGrid">'+entries.map(x=>
   '<button data-seed="'+e(x.id)+'">'+art(x.art,true)+'<b>'+e(x.title)+'</b><span>'+e(x.question)+'</span><small>'+i('plus',16)+'摘到灵感库</small></button>').join('')+'</div></section>';
 }
 function bindSeeds(){
  for(const b of $$('[data-seed]'))b.onclick=()=>{
   const x=data.results.find(x=>x.id===b.dataset.seed&&x.rev);
   if(x)book.quick({session:x.id,sessionHash:x.rev,question:x.title,text:[x.line,x.agreed,x.question].join('\n'),origin:'extract'});
  };
 }
 // Selected passages have their own draft slots. A second selection in
 // one discussion must never replace, or be replaced by, the first draft.
 function pickedText(...roots){
  const s=getSelection();
  if(!s?.rangeCount||s.isCollapsed)return '';
  const range=s.getRangeAt(0);
  const inside=node=>roots.some(root=>root?.contains(node));
  return inside(range.startContainer)&&inside(range.endContainer)?clip(s.toString().trim(),4000):'';
 }
 async function excerpt(base,text,button){
  if(!text)return book.quick(base);
  const bytes=new TextEncoder().encode(JSON.stringify([base.sessionHash||'',text]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(!button.isConnected||$('#pop')?.open)return;
  const slot=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  book.quick({...base,text},slot);
 }
 const assist=companion(ctx);
 const api={...ctx,assist,remote,excerpt,pickedText,starButton,bindStars,seeds,bindSeeds,list,assigned,selected,pick,replace,store,read,shared,
  get data(){return data;},get tab(){return mode;},
  quick:(...args)=>book.quick(...args),clip,ref,
  setState:patch=>history.replaceState({...history.state,...patch},''),
  at:()=>new URL(location.href).searchParams};
 const results=shelf(api),book=notes(api),studio=workshop(api);
 function header(){
  $('#brand').innerHTML=logo+'<span>Brainstorm</span>';
  let b=$('#bsBudget');
  if(!b){
   b=document.createElement('button');b.id='bsBudget';b.className='bsBudgetBtn';b.ariaLabel=L.meter;
   b.innerHTML=i('sliders')+'<span>'+e(L.meter)+'</span>';
   $('#refresh').before(b);
  }
  b.onclick=handle(assist.budget);
  const btn=$('#quick');btn.innerHTML=i('plus')+e(L.record);btn.onclick=()=>book.quick();
  $('#refresh').hidden=true;
  document.body.dataset.notebook=mode;
 }
 async function draw(tab){
  mode=tab;const s=++serial;
  const [feed,edition,project]=await Promise.all([get('feed'),get('idea-edition').catch(()=>({cards:[]})),
   s===1?source():request('/api/project'),assist.load()]);
  if(s!==serial)return '';
  data=notebook(feed,project.runs||[],edition);
  if(tab==='compare')data.materials=(await get('materials').catch(()=>({items:[]}))).items;
  for(const id of selected)if(assigned(id)?.archived)selected.delete(id);
  for(const id of selected)if(!assigned(id))selected.delete(id);
  store(vkey,[...selected]);
  const view=tab==='compare'?studio:tab==='library'?results:book;
  return view.draw();
 }
 function bind(tab){
  mode=tab;header();
  if(tab==='doc'||tab==='trace'){
   if(tab==='doc'&&$('#text')){
    const p=api.at(),id=p.get('id');
    if(id?.startsWith('session:')){
     const b=document.createElement('button');b.className='ref';b.innerHTML=i('plus')+e(L.excerpt);
     $('#outline')?.before(b);
     b.onclick=handle(()=>excerpt({session:id.slice(8),sessionHash:p.get('rev')||undefined,
      origin:'extract',text:''},pickedText($('#text')),b));
    }
   }
   return;
  }
  (tab==='compare'?studio:tab==='library'?results:book).bind();
 }
 return {draw,bind,quick:book.quick,refreshBriefs:shared.refresh,labels:L};
}
