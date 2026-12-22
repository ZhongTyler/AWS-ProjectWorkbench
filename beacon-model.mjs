// The reference preview and the downloadable game use the same drawing code.
export function drawHarbor(canvas,asset,seconds,player=22,color='#ffe89b'){
  const ctx=canvas.getContext('2d'),w=240,h=112;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.imageSmoothingEnabled=false;
  const rect=(x,y,width,height,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height);};
  rect(0,0,w,h,'#152d43');rect(0,64,w,48,'#2c5b69');rect(0,86,w,13,'#805f4c');
  for(let x=3;x<240;x+=17){rect(x,88,12,2,'#a27d5f');rect(x+5,100,3,10,'#384749');}
  for(let x=17;x<220;x+=33)rect(x,13+(x*7)%40,2,1,'#a9babc');
  rect(164,42,10,41,'#c3a878');rect(161,42,16,4,'#79654f');rect(165,34,8,8,'#e9d6a7');
  const phase=seconds%1;
  const bright=asset==='A'||phase<0.14||(phase>=0.25&&phase<0.41);
  rect(166,35,6,5,bright?color:'#89785f');if(bright){rect(156,37,8,1,'#f4cc7b');rect(174,37,12,1,'#f4cc7b');}
  rect(player,73,5,11,'#d17664');rect(player,71,5,4,'#ffe7bc');rect(player-1,84,3,2,'#d4cdad');rect(player+4,84,3,2,'#d4cdad');
  return bright;
}
export function makeBuild(asset,color='#ffe89b'){
  if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw Error('灯色应为六位十六进制值');
  if(!['A','B'].includes(asset))throw Error('未知信标版本');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>雾港信号 · 远景信标 ${asset}</title><style>body{max-width:680px;margin:24px auto;padding:0 16px;background:#142a37;color:#f4e8c4;font:16px/1.6 system-ui}canvas{display:block;width:100%;image-rendering:pixelated}button{padding:10px;margin:8px 8px 0 0}</style><h1>雾港信号</h1><p>沿码头走到灯塔下。</p><canvas aria-label="远景码头" data-asset="${asset}"></canvas><button id="left">向左</button><button id="right">向右</button><p id="result" aria-live="polite"></p><script>const asset=${JSON.stringify(asset)},canvas=document.querySelector('canvas');let x=22;const render=${drawHarbor.toString()};function step(dir){x=Math.max(2,Math.min(230,x+dir*12));document.getElementById('result').textContent=x>=160?'抵达灯塔。':'';}document.getElementById('left').onclick=()=>step(-1);document.getElementById('right').onclick=()=>step(1);onkeydown=e=>{if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1);};function tick(t){canvas.dataset.light=render(canvas,asset,t/1000,x,${JSON.stringify(color)})?'on':'off';requestAnimationFrame(tick);}requestAnimationFrame(tick);</script></html>`;
}
