import {esc as e,ico as icon,$,$$,request} from './pilot-common.js';
import {reviewUrl} from './pilot-detail.js';
const topics=['core','blade','arms','enemy','feedback','scope'];
const groups=['design','config','plan','draft'];
const href=(tab,page='design',topic='')=>'/pilot?'+new URLSearchParams({tab,page,topic});
const link=(tab,page,topic,label,active=false)=>'<a data-route href="'+e(href(tab,page,topic))+'" '+(active?'aria-current="page"':'')+'>'+e(label)+'</a>';
const glyph=s=>icon(s,16);
export function overview(about,play,image){
 const {facts:f,reader:R}=about,m=f.motion;
 const pending=!!about.motionHref,verified=pending&&f.known&&R.synced;
 const points=[[R.base,R.done],[R.dag,R.live],[R.hammer,R.working],[R.team,R.later]];
 return '<section class="lead"><div class="intro"><div class="live"><span></span>'+e(R.live)+'</div><h1>'+e(f.known?R.game:R.title)+'</h1><p>'+e(f.known?R.intro:R.known)+'</p>'+play+'</div>'+image+'</section>'+
 (verified?'<section class="pathBlock"><div class="row apart"><h2>'+R.milestones+'</h2>'+link('library','plan','',R.next)+'</div><ol>'+points.map(([title,status],n)=>'<li class="point p'+n+'"><i>'+(n<2?glyph('check'):'')+'</i><b>'+title+'</b><small>'+status+'</small></li>').join('')+'</ol></section>':'')+
 (pending?'<section class="decisionBar"><div><small>'+R.todo+'</small><h2>'+(verified?R.ask:e(m.label))+'</h2><p>'+(verified?R.reason:R.changed)+'</p></div><a class="primary" href="'+e(about.motionHref)+'">'+(verified?R.open:R.motion)+glyph('go')+'</a></section>':!R.synced?'<p>'+R.changed+'</p>':'');
}
export function handbook(R,trace,params){
 const past=!!trace,tab=past?'trace':'library';
 const page=past?'design':groups.includes(params.get('page'))?params.get('page'):'design';
 const chosen=topics.includes(params.get('topic'))?params.get('topic'):'';
 const items=past?trace.rows.map(([group,title,body,source,receipt],i)=>({
   group,title,body,key:'D'+i,extra:'<details><summary>'+e(R.original)+'</summary><h4>'+e(R.before)+'</h4><p>'+e(source)+'</p><h4>'+e(R.qq)+'</h4><p>'+e(receipt)+'</p></details>'
 })):R.items.map(([category,group,title,body],i)=>({category,group,title,body,key:'item'+i}));
 const list=past?items:items.filter(x=>x.category===page);
 const cats=topics.filter(t=>list.some(x=>x.group===t));
 const active=cats.includes(chosen)?chosen:cats[0];
 const cards=items.map(x=>{
  const isPlan=x.category==='plan',sub=past?'':x.category==='draft'?R.draft:isPlan?'':(['21','22','23','24','31','32','c9','c10'].includes(x.key)?R.later:['50'].includes(x.key)?'':R.live2);
  const txt=e(x.body).replace(/\d+(?:\.\d+)?(?:%| 秒| 点| 枚| 像素| 次)?/g,'<strong>$&</strong>');
  return '<article data-topic="'+x.group+'" data-key="'+x.key+'" data-part="'+(x.category||'design')+'"><small>'+e(R[x.group])+(sub&&sub!==R[x.group]?'　/　'+sub:'')+'</small><h3>'+e(x.title)+'</h3><p>'+txt+'</p>'+(x.extra||'')+'</article>';
 }).join('');
 return '<div class="readHead"><h1>'+(past?R.story:R.manual)+'</h1><input type="search" id="word" data-filter aria-label="'+(past?R.findStory:R.find)+'" placeholder="'+(past?R.findStory:R.find)+'"></div>'+
 (!R.synced?'<p role="status">'+R.err+'</p>':'<div id="handbook" data-page="'+page+'" data-selected="'+(active||'')+'">'+
 (!past?'<nav class="sheets">'+groups.map(g=>link(tab,g,'',R[g],g===page)).join('')+'</nav>':'')+
 '<div class="bookGrid'+(!cats.length?' noTopics':'')+'"><nav class="bookTopics">'+cats.map(t=>link(tab,page,t,R[t],active===t)).join('')+'</nav>'+
 '<div class="bookBody">'+cards+'<p id="noMatch" hidden>'+R.empty+'</p>'+
 (active?'<footer>'+link(past?'library':'trace','design',active,past?R.seeNow:R.story)+'</footer>':'')+'</div></div></div>');
}
export function filterBook(){
 const book=$('#handbook');if(!book){if($('#word'))$('#word').hidden=true;return;}
 function search(){
  const q=$('#word').value.trim().toLowerCase();
  let count=0;
  for(const card of $$('article[data-topic]')){
   const {topic,part,key}=card.dataset;
   const visible=q?(card.textContent+' '+key+' '+($('.sheets a[href*="page='+part+'"]')?.textContent||'')).toLowerCase().includes(q):
    part===book.dataset.page&&(!book.dataset.selected||book.dataset.selected===topic);
   card.hidden=!visible;if(visible)count++;
  }
  book.classList.toggle('searching',!!q);$('#noMatch').hidden=count>0;
 }
 $('#word').oninput=search;search();
}
export function shelf(R,assets){
 return '<h1 class="shelfName">'+e(R.assets)+'</h1><section class="rack"><h2>灯塔守卫 · 动作预览</h2><div>'+assets.map(a=>'<a class="figure" href="'+e(a.url)+'"><img width="100%" alt="" src="/pose/'+e(a.id)+'"><b>'+e(a.label)+glyph('go')+'</b></a>').join('')+'</div></section>';
}
