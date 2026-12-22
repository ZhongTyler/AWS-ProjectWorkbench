import {recordHref} from './record-view.js';
import {drawHarbor} from './beacon-model.mjs';
const tag=(name,text)=>Object.assign(document.createElement(name),{textContent:text??''});
export function beaconDesk(host,request,notify,options={}){
  let project,stamp='',timer=0,epoch=0,scale='actual',paused=false;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const motionChanged=()=>{if(media.matches&&project&&!host.hidden&&host.isConnected){paused=true;render();}};
  media.addEventListener('change',motionChanged);
  function stop(){cancelAnimationFrame(timer);timer=0;}
  async function render(){
    const seq=++epoch;stop();
    try{
      const s=await request('/api/beacon');if(seq!==epoch)return;
      host.replaceChildren();host.hidden=false;
      host.append(tag('h3','港口远景 · 信标审阅'));
      const status=tag('p','远景选择：'+(s.choice??'待审')+'　当前构建：'+s.installed);status.setAttribute('role','status');
      const buildLink=tag('a','查看构建记录 · 修订 '+s.build.rev);
      buildLink.href=options.recordHref?.(s.build)??recordHref(project,s.build.id,s.build.rev);
      host.append(status,buildLink);
      const select=tag('select');select.setAttribute('aria-label','预览比例');select.add(new Option('游戏内尺寸','actual'));select.add(new Option('放大两倍','large'));select.value=scale;
      select.onchange=()=>{scale=select.value;host.dataset.scale=scale;};host.dataset.scale=scale;
      const motion=tag('button');motion.type='button';
      if(media.matches)paused=true;
      const motionLabel=()=>{motion.textContent=paused?'播放两版动画':'暂停两版动画';};
      motion.onclick=()=>{paused=!paused;motionLabel();stop();tick(performance.now());};motionLabel();host.append(select,motion);
      const gallery=tag('div');gallery.className='beacon-gallery';host.append(gallery);
      const canvases=[];
      for(const v of ['A','B']){
        const fig=tag('figure'),caption=tag('figcaption',v==='A'?'A · 持续亮光':'B · 双脉冲'),cv=tag('canvas');cv.setAttribute('aria-label',caption.textContent);
        canvases.push([cv,v]);fig.append(cv,caption);gallery.append(fig);
        const b=tag('button','远景采用 '+v);b.type='button';
        b.onclick=async()=>{b.disabled=true;try{
          await request('/api/beacon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({variant:v,expected:s.review.rev,requestId:crypto.randomUUID()})});
          await render();notify('已保存远景选择。');
        }catch(e){notify(e.message);await render();}};
        if(options.canWrite!==false)fig.append(b);
      }
      function tick(t){
        for(const [cv,v] of canvases)drawHarbor(cv,v,paused?0.2:t/1000);
        if(!paused&&!host.hidden&&host.isConnected&&seq===epoch)timer=requestAnimationFrame(tick);
      }tick(performance.now());

      const a=tag('a','下载当前试玩包 · '+s.installed);a.href=options.fileHref?.(s.build)??('/api/delivery?'+new URLSearchParams({id:s.build.id,rev:s.build.rev}));a.download=s.build.artifact.name;host.append(a);
    }catch(e){if(seq===epoch){host.hidden=false;host.textContent=e.message;}}
  }
  const show=function(view,kind){
    if(!view.config.demo||!['assets','compare','installs'].includes(kind)||!view.records.some(r=>r.id==='beacon-build')){
      stop();epoch++;stamp='';host.hidden=true;return;
    }
    project=view.config.projectId;
    const next=[...view.records.filter(r=>['beacon-review','beacon-build'].includes(r.id)).map(r=>r.rev)].join('/');
    if(stamp===next)return;stamp=next;render();
  };
  show.destroy=()=>{stop();epoch++;host.hidden=true;media.removeEventListener('change',motionChanged);};
  return show;
}
