import {captionRows} from './examples.mjs';
const tag=(name,text='')=>{const e=document.createElement(name);e.textContent=text;return e;};
function action(label,fn){const b=tag('button',label);b.type='button';b.onclick=fn;return b;}
function captionLab(box){
  box.append(tag('h3','字幕时间轴校正器'));
  const label=tag('label','整体偏移（毫秒）'), input=tag('input');input.type='number';input.min=-60000;input.max=60000;input.value=-500;label.append(input);box.append(label);
  const table=tag('table'),msg=tag('div');box.append(table,msg);
  const update=()=>{
    try{
      const off=Number(input.value),a=captionRows(off,true),b=captionRows(off);
      table.replaceChildren();
      const header=table.insertRow();
      for(const name of ['输入','旧工具','修订版'])header.append(tag('th',name));
      for(let i=0;i<a.length;i++){const row=table.insertRow();for(const interval of [a[i].original,a[i].result,b[i].result])row.insertCell().textContent=interval.join(' – ');}
      msg.textContent='';
    }catch(e){msg.textContent=e.message;}
  };
  input.oninput=update;update();
  box.append(action('下载校正结果',()=>{
    const interval=captionRows(Number(input.value));
    const stamp=ms=>new Date(ms).toISOString().slice(11,23).replace('.',',');
    const body=interval.map((r,i)=>(i+1)+'\n'+r.result.map(stamp).join(' --> ')+'\n'+['码头出现了闪光。','靠近旧仓库。','你找到了入口。'][i]+'\n').join('\n');
    const a=tag('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));a.download='校正字幕.srt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }));
}
function gameLab(box){
  box.append(tag('h3','雾港信号 · 码头试玩'));
  const version=tag('select');version.setAttribute('aria-label','试玩版本');version.add(new Option('v1 · 环境光','1'));version.add(new Option('v2 · 轮廓闪光','2'));
  const zone=tag('div');zone.className='dock';const report=tag('p','沿码头找出通往灯塔的入口。');report.setAttribute('aria-live','polite');
  function reset(){zone.replaceChildren();report.textContent='沿码头找出通往灯塔的入口。';
    for(const place of ['旧吊机','渔船','仓库门']){
      const b=action(place,()=>{report.textContent=place==='仓库门'?'暗门打开了。你抵达灯塔。':'这里没有入口。再看看码头。';});
      if(place==='仓库门'&&version.value==='2')b.className='beacon';zone.append(b);
    }
  }
  box.append(version,zone,report,action('重新试玩',reset));version.onchange=reset;reset();
}
export function mountLab(target,kind){
  target.replaceChildren();if(['timeline','versions','cases'].includes(kind))captionLab(target);else if(kind==='builds')gameLab(target);
  target.hidden=!target.childElementCount;
}
