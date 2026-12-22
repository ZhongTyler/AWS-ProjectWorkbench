const path={
  search:'M20.5 20.5l-5.1-5.1M17.4 10.2a7.2 7.2 0 1 1-14.4 0 7.2 7.2 0 0 1 14.4 0Z',
  star:'M12 3l2.94 5.95 6.56.96-4.75 4.62 1.12 6.55L12 18l-5.87 3.08 1.12-6.55L2.5 9.9l6.56-.96Z',
  heart:'M12 20.6 3.77 12.6C-2.15 6.65 6.42-.03 12 5.86c5.58-5.89 14.15.79 8.23 6.74Z',
  bookmark:'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z',
  book:'M3 4.6q4.6-2 9 1 4.4-3 9-1v14.1q-4.7-1.8-9 1.1-4.3-2.9-9-1.1ZM12 5.6v14.2',
  guide:'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM19 17H6c-2.5 0-2.5 4 0 4M8 8h7M8 11h4',
  stack:'M2.5 7.8 12 3l9.5 4.8L12 12.6ZM2.5 12l9.5 4.8 9.5-4.8M2.5 16.3 12 21l9.5-4.7',
  select:'M3 3h18v18H3ZM7 11.8l3.4 3.4L17 8.7',
  add:'M12 5v14M5 12h14',minus:'M5 12h14',
  check:'m4.5 12 5 5 10-10',x:'m6 6 12 12M6 18 18 6',
  down:'m6.8 9.2 5.2 5.2 5.2-5.2',next:'m9 6 6 6-6 6',prev:'m15 6-6 6 6 6',
  back:'M20 12H4m6-6-6 6 6 6',go:'M4 12h16m-6-6 6 6-6 6',
  external:'M5 19 18.4 5.6M6 5h13v13',
  tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  side:'M4 3.7h16q1 0 1 1v14.6q0 1-1 1H4q-1 0-1-1V4.7q0-1 1-1ZM9 4v16M3 9h6m-6 6h6',
  clip:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM10 8l6 4-6 4Z',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  person:'M15.8 7a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 0 1 7.6 0ZM4.5 20v-1c0-3 3.1-5 7.5-5s7.5 2 7.5 5v1Z',
  user:'M4 20v-2c0-2.2 3.1-4.5 8-4.5s8 2.3 8 4.5v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  sword:'m3 21 6-6m-4-4 8 8m-6-6L17 3h4v4L11 17m1-5 4-4',
  comp:'M10 4H4v16h6ZM14 4h6v16h-6Z',
  play:'M7 4.4a.6.6 0 0 1 .9-.5l12 7.6a.6.6 0 0 1 0 1l-12 7.6a.6.6 0 0 1-.9-.5Z',
  pause:'M6 5h4v14H6ZM14 5h4v14h-4Z',
  stepback:'M18 5 8 12l10 7ZM5 5v14',step:'M6 5l10 7-10 7ZM19 5v14',
  loop:'M4 11V9a3 3 0 0 1 3-3h13m-3-3 3 3-3 3m3 4v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3',
  replay:'m4 4 .3 5.2H10M5 8a8 8 0 1 1-1 7',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  reduce:'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5',
  focus:'M3 12h3m12 0h3M12 3v3m0 12v3m7-9a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  grid:'M3 4h18v16H3ZM9 4v16m6-16v16M3 9h18M3 15h18',
  pin:'M4 16V6q0-2 2-2h12q2 0 2 2v10q0 2-2 2H9l-5 3ZM12 8v6m-3-3h6',
  comment:'M3 16V6q0-2 2-2h14q2 0 2 2v10q0 2-2 2H9l-6 3ZM7 9h10M7 13h6',
  save:'M4 3h12l5 5v13H3V3Zm3 0v7h9V3M7 21v-7h10v7',
  photo:'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  copy:'M9 8h10v13H9ZM6 16H4V3h10v2',
  exchange:'M4 7h16l-4-4m4 14H4l4 4',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.5',
  link:'M9.5 14.5l5-5m-5.4-.8 3.5-3.5A4.4 4.4 0 0 1 19 11.6l-3.5 3.5m-7 0L5 18.6a4.4 4.4 0 0 1-6.3-6.3l3.5-3.5'.replace('m-7 0L5 18.6a4.4 4.4 0 0 1-6.3-6.3l3.5-3.5','m-1.1.1-3.5 3.5A4.4 4.4 0 0 1 4.6 12.4l3.5-3.5'),
  flag:'M5 21V4c6-4 9 4 15 0v10c-6 4-9-4-15 0',
  lock:'M5 10h14v11H5Zm3 0V7a4 4 0 1 1 8 0v3m-4 4v3',
  history:'M4 5v5h5M4.5 9a8.5 8.5 0 1 1-.2 5m7.7-7v5l3 2',
  eye:'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  dots:'M5 12h.1m6.9 0h.1m6.9 0h.1',
  mark:'M12 3c-4 0-7 3-7 7q0 4.5 7 11 7-6.5 7-11c0-4-3-7-7-7ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'
};
export const $=(q,n=document)=>n.querySelector(q),$$=(q,n=document)=>[...n.querySelectorAll(q)];
export const esc=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
export const icon=(n,w=18,fill=false)=>n?'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="'+(fill||['play','pause'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(n==='dots'?3.6:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+path[n]+'"/></svg>':'';
export const btn=(action,ic,name='',cls='',extra='',hint='')=>'<button type="button" data-act="'+action+'" class="'+cls+'" '+(hint?'aria-label="'+esc(hint)+'" title="'+esc(hint)+'" ':'')+extra+'>'+icon(ic)+(name?'<span>'+esc(name)+'</span>':'')+'</button>';
export const on=(ok)=>' aria-pressed="'+!!ok+'" ';
export const time=x=>Math.max(0,x).toFixed(2);
export const idAttr=x=>' data-id="'+esc(x)+'" ';
export const active=(key,value)=>key===value?' active':'';
export const dateTime=ts=>new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(ts));
export const seq=()=>crypto.randomUUID();
export const options=(pairs,value)=>pairs.map(p=>'<option value="'+esc(p[0])+'"'+(String(p[0])===String(value)?' selected':'')+'>'+esc(p[1])+'</option>').join('');
export const compact=(text,limit=100)=>text.length<=limit?text:text.slice(0,limit-1)+'…';
let timer;export function toast(msg,life=2750){
 const el=$('#toast');if(!el)return;el.textContent=msg;el.classList.add('shown');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('shown'),life)
}
export const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
export const afterFrame=()=>new Promise(ok=>requestAnimationFrame(ok));
export const sel=(name,opts,val,aria,cls='')=>'<span class="select '+cls+'"><select aria-label="'+esc(aria)+'" data-key="'+name+'">'+options(opts,val)+'</select>'+icon('down',15)+'</span>';
