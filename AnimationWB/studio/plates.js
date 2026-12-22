import {btn,esc,icon,on,$} from './ui.js';
import {sceneSpec,rowBy} from './render.js';
export function plates(s){
 const r=rowBy(s.id),weapon=sceneSpec(s)?.params?.weapon;
 return (window.BOARDS?.[r.asset]||[]).filter(t=>{
  if(r.asset==='player-hammer')return /^third-/.test(r.preset)&&s.variant===0;
  if(r.asset==='edge-m23')return (!r.variants||s.variant===1)&&t.id===weapon;
  if(r.asset==='trio-step-r1'||r.asset==='relay-m45')return t.id===weapon;
  if(r.asset==='trio-r1')return t.id===weapon||weapon==='hammer'&&t.id==='hammer-oblique';
  return true
 })
}
// Keep the chosen pose in view when the original is wider than the screen.
// Read the pointer before the modal replaces its children.
function zoomAnchor(e){
 const image=e?.target?.closest('.plate-image')?.querySelector('img');
 if(e?.detail>0&&image?.naturalWidth){
   const b=image.getBoundingClientRect();
   if(b.width&&b.height&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)
     return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];
 }
 return [.5,.5]
}
export function showBoards(modal,s,index,larger,event){
 const r=rowBy(s.id),a=plates(s),item=a[index];
 if(!item)return;
 const anchor=larger?zoomAnchor(event):null,fromFooter=event?.target?.closest('.foot');
 const bar=a.length>1?'<div class="plate-tabs scroller">'+a.map((t,i)=>btn('plate','',t.label,'chip','data-i="'+i+'"'+on(i===index))).join('')+'</div>':'';
 modal('plates',r.name+' · 图板',bar+'<button data-act="magnify" data-i="'+index+'" class="plate-image'+(larger?' bigger':'')+'" aria-label="'+(larger?'缩小':'查看原尺寸')+'"><img src="/board/'+item.key+'" alt="'+esc(item.label)+'"></button><footer class="foot"><span class="light">'+esc(item.label)+'</span>'+btn('magnify',larger?'reduce':'expand',larger?'适合窗口':'原尺寸','sub','data-i="'+index+'"')+btn('close','back','回到动作','primary')+'</footer>','board-modal');
 const img=$('.plate-image img'),pane=img.parentElement,zoom=$('.board-modal .foot [data-act=magnify]');
 function broken(){
   if(!img.isConnected)return;
   if(document.activeElement===pane||document.activeElement===zoom)$('.board-modal .foot [data-act=close]').focus({preventScroll:true});
   zoom.hidden=true;zoom.disabled=true;
   pane.className='empty mini';pane.disabled=true;pane.textContent='这张图板已更新或暂时不可用。'
 }
 function reveal(){
   if(!larger||!img.isConnected)return;
   pane.scrollLeft=img.clientWidth*anchor[0]-pane.clientWidth/2;
   pane.scrollTop=img.clientHeight*anchor[1]-pane.clientHeight/2
 }
 if(event)(fromFooter?zoom:pane).focus({preventScroll:true});
 if(img.complete){if(img.naturalWidth)reveal();else broken()}
 else{img.onload=reveal;img.onerror=broken}
}
