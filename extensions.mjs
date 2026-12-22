import {readFileSync,existsSync,realpathSync,statSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {Problem} from './store.mjs';

const idPattern=/^project\.[a-z][a-z0-9-]{0,47}$/;
const color=/^#[0-9a-f]{6}$/i;
const builtinThemes=['paper','harbor','plum'];
const canonical=(key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value;
export const fingerprint=value=>createHash('sha256').update(JSON.stringify(value,canonical)).digest('hex');
const invalid=message=>{throw new Problem(409,message);};
const unique=values=>Array.isArray(values)&&new Set(values).size===values.length;
function luminance(hex){
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return r*0.2126+g*0.7152+b*0.0722;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
export function apiAt(dir){
  const file=join(dir,'extension-api.json');return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
}
export function validateExtensions(manifest,api,base){
  if(!manifest||!api||manifest.contract!==api.contract||manifest.contract!==1)invalid('此运行时无法读取项目扩展接口版本');
  if(!Array.isArray(manifest.modules)||!Array.isArray(manifest.themes)||manifest.modules.length>48||manifest.themes.length>24)invalid('扩展清单无效');
  const ids=new Set(Object.keys(base.modules)),themes=new Set(builtinThemes);
  for(const m of manifest.modules){
    if(!m||!idPattern.test(m.id)||ids.has(m.id)||typeof m.label!=='string'||!m.label.trim()||m.label.length>80)invalid('模块 ID 或显示名无效');
    ids.add(m.id);
    if(!Number.isSafeInteger(m.version)||m.version<1||!api.dataVersions.includes(m.dataVersion)||!api.sources.includes(m.source)||!api.views.includes(m.view))invalid('模块的数据或展示版本不兼容：'+m.id);
    if(!unique(m.actions)||!m.actions.includes('read')||m.actions.some(k=>!api.actions.includes(k))||!unique(m.requires))invalid('模块的动作或依赖无效：'+m.id);
  }
  const map=new Map(manifest.modules.map(m=>[m.id,m]));
  const checked=new Set();
  function traverse(id,stack){
    if(checked.has(id))return;
    if(stack.includes(id))invalid('模块依赖成环：'+[...stack,id].join(' → '));
    for(const dep of map.get(id)?.requires??[]){if(!ids.has(dep))invalid('缺少所需模块：'+dep);traverse(dep,[...stack,id]);}
    checked.add(id);
  }
  for(const m of manifest.modules)traverse(m.id,[]);
  for(const t of manifest.themes){
    if(!t||!idPattern.test(t.id)||themes.has(t.id)||typeof t.label!=='string'||!t.label.trim()||t.label.length>80||t.version!==api.themeVersion)invalid('主题身份或版本不兼容');
    if(![t.paper,t.edge,t.ink].every(v=>typeof v==='string'&&color.test(v))||contrast(t.ink,t.paper)<4.5||contrast(t.edge,t.paper)<3)invalid('主题正文或强调边线对比度不足：'+t.id);
    if(t.artwork&&(!/^[A-Za-z0-9_-]{1,70}\.png$/.test(t.artwork.file)||!/^[a-f0-9]{64}$/.test(t.artwork.sha256)))invalid('主题配图需要 branding 中的 PNG 文件名和摘要');
    themes.add(t.id);
  }
  if(manifest.defaultTheme!=null&&!themes.has(manifest.defaultTheme))invalid('默认主题未登记');
  return manifest;
}
export function validateDependencies(enabled,manifest){
  for(const m of manifest?.modules??[])if(enabled.includes(m.id)){
    const missing=m.requires.filter(k=>!enabled.includes(k));if(missing.length)invalid(m.label+' 需要先启用 '+missing.join('、'));
  }
}
export function projectCatalog(base,config){
  const registered=Object.fromEntries((config.extensions?.modules??[]).map(m=>[m.id,m.label]));
  return {...base,modules:{...base.modules,...registered}};
}
export function moduleCanWrite(config,id){
  const m=config.extensions?.modules.find(m=>m.id===id);
  return m?config.modules.includes(id)&&m.actions.includes('save'):typeof id==='string'&&!id.startsWith('project.');
}
export function extensionPlan(config,proposal,api,base){
  const manifest=validateExtensions(proposal,api,base),old=config.extensions??{modules:[],themes:[]};
  const changes=(before,after)=>({add:after.filter(m=>!before.some(o=>o.id===m.id)).map(m=>m.id),
    change:after.filter(m=>before.some(o=>o.id===m.id&&fingerprint(o)!==fingerprint(m))).map(m=>m.id),
    remove:before.filter(o=>!after.some(m=>m.id===o.id)).map(m=>m.id)});
  const modules=changes(old.modules,manifest.modules),themes=changes(old.themes,manifest.themes);
  if(modules.remove.some(id=>config.modules.includes(id)))invalid('请先停用将移除的模块');
  for(const m of manifest.modules){const previous=old.modules.find(o=>o.id===m.id);
    if(previous&&(m.version<previous.version||(m.version===previous.version&&fingerprint(previous)!==fingerprint(m))))invalid('模块声明变化需提高版本：'+m.id);
  }
  validateDependencies(config.modules,manifest);
  return {project:config.projectId,expected:config.configRevision??0,manifest,modules,themes,
    preview:fingerprint([config.projectId,config.configRevision??0,manifest])};
}
export function themeImage(root,theme){
  if(!theme?.artwork)throw new Problem(404,'此主题没有配图');
  const base=join(root,'workbench','branding'),file=join(base,theme.artwork.file);
  if(!existsSync(file)||dirname(realpathSync(file))!==realpathSync(base)||dirname(realpathSync(base))!==realpathSync(join(root,'workbench'))||statSync(file).size>2097152)invalid('主题配图缺失、超出目录或超过 2 MiB');
  const bytes=readFileSync(file);
  if(bytes.length<45||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||createHash('sha256').update(bytes).digest('hex')!==theme.artwork.sha256)invalid('主题配图内容与清单不一致');
  return bytes;
}
export function checkImages(root,manifest){for(const t of manifest.themes)if(t.artwork)themeImage(root,t);}
export function themeCss(config){
  return (config.extensions?.themes??[]).map(t=>'[data-theme="'+t.id+'"]{--tile-paper:'+t.paper+';--tile-edge:'+t.edge+';--tile-ink:'+t.ink+';'+(t.artwork?'--project-art:url("/project-art?id='+t.id+'&v='+t.artwork.sha256+'");':'')+'}').join('\n');
}
