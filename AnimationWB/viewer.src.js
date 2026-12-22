import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
const $=s=>document.querySelector(s),library=[],notes=[];
let position=0,playing=true;
function sample(height,title,id){
 const root=new T.Group(),cube=new T.Mesh(new T.BoxGeometry(.85,.85,.85),new T.MeshStandardMaterial({color:0x7ce6c8}));
 root.add(cube);cube.name='sample';
 const clip=new T.AnimationClip(title,1.5,[new T.NumberKeyframeTrack('sample.position[y]',[0,.25,.6,1,1.2,1.5],[.48,.43,height,.43,.55,.48])]);
 return {root,clip,title,id,index:0};
}
library.push(sample(1.4,'轻跳','example-low-v1'),sample(2.2,'高跳','example-high-v1'));
const sides=[...document.querySelectorAll('article')].map((panel,i)=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1.4,.01,100),renderer=new T.WebGLRenderer({antialias:true});
 renderer.setSize(840,600,false);renderer.setClearColor(0x192529);panel.append(renderer.domElement);
 const orbit=new OrbitControls(camera,renderer.domElement);
 camera.position.set(3,2.5,5);orbit.target.set(0,1,0);orbit.update();
 const light=new T.DirectionalLight(0xffffff,2);light.position.set(3,7,4);
 scene.add(new T.GridHelper(10,20,0x67ad9e,0x364647),new T.HemisphereLight(0xf4ffff,0x849aac,1.8),light);
 const select=panel.querySelector('select');
 let object,mixer;
 const choice=()=>library[select.selectedIndex];
 function populate(){while(select.length<library.length){const k=select.length;select.add(new Option(library[k].title,k))}}
 function show(){
  if(object)scene.remove(object);
  const {root,clip}=choice();object=clone(root);scene.add(object);
  mixer=new T.AnimationMixer(object);const action=mixer.clipAction(clip);
  action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  return action;
 }
 populate();select.selectedIndex=i;let action=show();
 select.onchange=()=>{action=show();position=0};
 return {populate,choice,draw(t){action.paused=false;mixer.setTime(Math.min(t,choice().clip.duration));renderer.render(scene,camera)}};
});
const mgr=new T.LoadingManager();
mgr.setURLModifier(url=>{if(!/^(blob:|data:)/.test(url))throw Error('仅支持内嵌资源');return url});
const originals=new Map();
const status=text=>$('#status').textContent=text;
const digest=async buf=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),b=>b.toString(16).padStart(2,'0')).join('');
function encode(buf){
 const bytes=new Uint8Array(buf);let s='';
 for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(s);
}
async function parseModel(buf,name,expected){
 if(buf.byteLength<20||new DataView(buf).getUint32(0,true)!==0x46546c67)throw Error('需要 GLB 文件');
 const id=await digest(buf);
 if(expected!==undefined&&id!==expected)throw Error('文件与动作摘要不符');
 if(originals.has(id))return null;
 const glb=await new GLTFLoader(mgr).parseAsync(buf,'');
 if(!glb.animations.length)throw Error('没有动作轨道');
 const entries=glb.animations.map((clip,index)=>({root:glb.scene,clip,index,id,title:name+' · '+(clip.name||index)+' · '+id.slice(0,8)}));
 return {entries,id,name,buf};
}
function addModel(model){
 if(!model||originals.has(model.id))return;
 const {id,name,buf,entries}=model;
 originals.set(id,{id,name,buf});library.push(...entries);sides.forEach(s=>s.populate());list();
}
function choose(i,k){
 const select=document.querySelectorAll('article select')[i];
 select.selectedIndex=k;select.onchange();
}
function list(){
 const body=$('#library');body.replaceChildren();
 const q=$('#search').value.toLowerCase();
 library.forEach((r,k)=>{
  if(!r.title.toLowerCase().includes(q))return;
  const line=document.createElement('div');line.textContent=r.title+' · '+r.clip.duration.toFixed(2)+' s ';
  ['放到 A','放到 B'].forEach((name,i)=>{
   const button=document.createElement('button');button.textContent=name;button.onclick=()=>choose(i,k);line.append(button)
  });body.append(line)
 });
}
$('#search').oninput=list;list();
$('#load').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';
 const errors=[];
 for(const file of files)try{addModel(await parseModel(await file.arrayBuffer(),file.name))}
 catch(err){errors.push(file.name+' · '+err.message)}
 status('库中有 '+originals.size+' 个文件。'+errors.join(' / '));
};
function record(note){
 const li=document.createElement('li'),button=document.createElement('button');
 button.textContent='定位 '+note.seconds.toFixed(3)+' s';
 button.onclick=()=>{
  const indices=note.pair.map(x=>library.findIndex(r=>r.id===x.id&&r.index===x.index));
  if(indices.includes(-1)){status('缺少记录对应的原始动作版本，请导入相同文件。');return}
  indices.forEach((k,i)=>choose(i,k));seek(note.seconds)
 };
 li.append(button,' '+note.pair.map(x=>x.title).join(' / ')+' · '+note.text);
 $('ol').append(li);notes.push(note);
}
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function packet(){return {schema:1,project:$('#project').value.trim(),notes}}
$('#save').onclick=()=>download('motion-review.json',packet());
$('#archive').onclick=()=>download('motion-library.json',{...packet(),models:[...originals.values()].map(({id,name,buf})=>({id,name,data:encode(buf)}))});
$('#restore').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;e.target.value='';
 try{
  const data=JSON.parse(await file.text());
  if(data.schema!==1||!Array.isArray(data.notes)||typeof data.project!=='string')throw Error('不支持的审阅格式');
  if($('#project').value.trim()!==data.project&&(originals.size||notes.length||$('#project').value.trim()))throw Error('项目不同，请在新页面打开');
  const models=[];
  for(const m of data.models??[]){
   if(typeof m.name!=='string'||typeof m.id!=='string')throw Error('文件标识不完整');
   models.push(await parseModel(Uint8Array.from(atob(m.data),ch=>ch.charCodeAt(0)).buffer,m.name,m.id))
  }
  for(const n of data.notes){
   if(typeof n.text!=='string'||!Number.isFinite(n.seconds)||n.seconds<0||!Array.isArray(n.pair)||n.pair.length!==2||
      n.pair.some(x=>typeof x.title!=='string'||typeof x.id!=='string'||!Number.isSafeInteger(x.index)||x.index<0))throw Error('审阅记录不完整')
  }
  models.forEach(addModel);$('#project').value=data.project;
  const seen=new Set(notes.map(n=>JSON.stringify(n)));
  for(const n of data.notes){const key=JSON.stringify(n);if(!seen.has(key)){record(n);seen.add(key)}}
  status('已合入 '+notes.length+' 条意见。点击时间可定位对应版本。')
 }catch(err){status(err.message)}
};

const max=()=>Math.max(...sides.map(s=>s.choice().clip.duration),.001);
function play(v){playing=v;$('#play').textContent=v?'暂停':'播放'}
function seek(v){play(false);position=Math.max(0,Math.min(max(),v))}
$('#play').onclick=()=>play(!playing);
$('#back').onclick=()=>seek(position-1/60);$('#next').onclick=()=>seek(position+1/60);
$('#time').oninput=e=>seek(+e.target.value);
$('#mark').onclick=()=>{
 const text=$('#note').value.trim();if(!text)return;play(false);
 const pair=sides.map(s=>{const {id,index,title}=s.choice();return {id,index,title}});
 record({seconds:position,pair,text});$('#note').value='';
};
let last=performance.now();
function frame(now){if(playing)position=(position+(now-last)/1000)%max();last=now;
 $('#time').max=max();$('#time').value=position;$('#at').textContent=position.toFixed(3)+' s';
 sides.forEach(s=>s.draw(position));requestAnimationFrame(frame)}
requestAnimationFrame(frame);
