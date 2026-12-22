import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const icons=JSON.parse(read('icons.json'));
export const styles=read('landing.css');
export const examples=JSON.parse(read('examples.json'));
const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const names=['project','motion','library','ideas','compare','play'];
export function landing(groups,links){
 let n=0;
 const sections=groups.map(({name,cards},i)=>{
  const list=cards.map(([id,title,note])=>{
   const j=names.indexOf(id);
   if(j<0||!links[id])return '';
   const href=links[id];
   if(!/^\/[a-zA-Z0-9][a-zA-Z0-9_./?=&%-]*$/.test(href)||href.includes('..'))throw Error('Only local workbench routes are allowed');
   return '<a class="option '+['project','ideas','wind'][i]+'" id="'+id+'" rel="noreferrer" target="_blank" href="'+text(href)+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[j]+'"/></svg><div><h3>'+text(title)+'</h3><p>'+text(note)+'</p></div><span>↗</span></a>';
  }).join('');
  if(!list)return '';
  return '<section'+(i===2?' class="game"':'')+'><h2><span>'+String(++n).padStart(2,'0')+'</span>'+text(name)+'</h2><div class="grid">'+list+'</div></section>';
 }).join('');
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ProjectWorkbench</title><link rel="stylesheet" href="/landing.css"></head><body><main><header><b><span class="logo"></span>ProjectWorkbench</b><div class="guideNav"><small>本机体验</small><a class="offline" href="/presets">全部预设 ↗</a></div></header><h1>这次想做什么？</h1><p>体验记录保存在本机。示例使用虚构资料，独立于你的项目。</p>'+sections+'<footer><div><p>页面打不开时，请重新运行 launch-examples.cmd 或 node demo-gallery.mjs。</p><p>工作台不会自动发消息，也不会替你确认验收。</p></div></footer></main></body></html>';
}
