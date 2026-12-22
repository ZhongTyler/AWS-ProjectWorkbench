import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sideKey,sideFor,receiptFor} from './studio/binding.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const read=name=>JSON.parse(readFileSync(new URL('./desk/'+name+'.js',import.meta.url),'utf8').trim().split('=').slice(1).join('=').slice(0,-1));
export function library(paths){
 const data=read('data'),events=read('events'),media=new Map();
 if(paths.length>12)throw Error('每次最多选择 12 个 GLB');
 for(const file of paths){
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.size>32*1024*1024||!file.toLowerCase().endsWith('.glb'))throw Error('请指定 32 MB 以内的普通 GLB 文件');
  const b=readFileSync(file);
  if(b.length<24||b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length||b.readUInt32LE(16)!==0x4e4f534a)throw Error('GLB 文件头或长度异常');
  const n=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+n));
  if(!g.animations?.length||g.animations.length>100||g.buffers?.length!==1||g.buffers[0].uri!==undefined||g.images?.some(x=>x.uri!==undefined)||g.extensionsRequired?.length)throw Error('需要内嵌资源且不依赖额外解码的 GLB 动画');
  const signature=digest(b),key='local-'+signature;
  if(media.has(key))continue;
  media.set(key,b);
  for(const [index,a] of g.animations.entries()){
   const duration=Math.max(...a.samplers.map(s=>g.accessors[s.input].max?.[0]));
   if(!Number.isFinite(duration)||duration<=0||duration>600)throw Error('请核对动画时间范围');
   const id=key+'-'+index,clip='track-'+index;
   const name=(String(a.name||'动作').replace(/[^\p{L}\p{N} _.-]/gu,'').slice(0,50)||'动作')+' · '+signature.slice(0,6)+' / '+(index+1);
   const row={id,kind:'clip',family:'local',name,clip,clipIndex:index,type:'表演',tone:'sea',tags:['本地'],yaw:35,key,signature,ref:id,source:'本地导入',duration,body:'原模型',scope:'本地参考',models:['local'],weapon:'无',pose:.42,group:[]};
   data.rows.push(row);data.fonts.local='原模型';data.rigs.local=['local'];
   const side=sideFor(row);
   events[sideKey(side)]={duration,events:[],stamp:receiptFor(row,side,data)};
  }
 }
 return {data,events,media};
}
