import {createHash} from 'node:crypto';
import {save,read,Problem} from './store.mjs';
import {deliveredFile} from './handoff.mjs';
import {harborBuild,readHarborBuild} from './harbor-scene.mjs';

const prefix='harbor-feedback:';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const ref=row=>({id:row.id,rev:row.rev});
export function openHarborFeedback(db,catalog,config,input){
  if(!config.demo||config.preset!=='game-play'||!config.modules.includes('tasks')||!config.modules.includes('builds'))throw new Problem(409,'请在试玩预设启用构建与待办');
  const {key,version,x,y,note,png}=input??{};
  if(typeof key!=='string'||!/^[-a-z0-9]{12,80}$/i.test(key)||typeof note!=='string'||!note.trim()||note.length>2000||
    !Number.isInteger(x)||x<0||x>=240||!Number.isInteger(y)||y<0||y>=112||![1,2].includes(version))throw new Problem(400,'请提供版本、批注与画面位置');
  if(typeof png!=='string'||png.length>160000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(png))throw new Problem(400,'需要试玩画面 PNG');
  const bytes=Buffer.from(png.slice('data:image/png;base64,'.length),'base64');
  if(bytes.length<45||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)!==240||bytes.readUInt32BE(20)!==112||bytes.subarray(-8).toString('hex')!=='49454e44ae426082')throw new Problem(400,'画面应为 240 × 112 PNG');
  const refs=[];
  if(input.goal){
    const {id,rev}=input.goal;
    const goal=config.modules.includes('goals')&&typeof id==='string'&&Number.isSafeInteger(rev)&&rev>0&&read(db,id,rev);
    if(goal?.kind!=='goals')throw new Problem(409,'所选里程碑修订不可用，请重新选择');
    refs.push(ref(goal));
  }
  const buildId='harbor-build-v'+version,spec=Buffer.from(JSON.stringify(harborBuild(version)));
  const build=save(db,catalog,{kind:'builds',id:buildId,requestId:buildId,expected:0,patch:{title:'雾港信号 v'+version,note:'240 × 112 码头场景'}},{attachment:{name:'harbor-v'+version+'.json',bytes:spec,hash:sha(spec)}});
  return save(db,catalog,{kind:'tasks',id:prefix+key,requestId:'capture:'+key,expected:0,patch:{title:note.trim().split('\n')[0].slice(0,72),note:note.trim()+'\n画面坐标 ('+x+', '+y+')',refs:[ref(build),...refs]}},
    {attachment:{name:'harbor-v'+version+'-'+x+'-'+y+'.png',bytes,hash:sha(bytes)}});
}
export function feedbackSource(db,id){
  const original=typeof id==='string'&&id.startsWith(prefix)&&read(db,id,1);
  if(!original||!original.artifact?.name.endsWith('.png'))throw new Problem(404,'找不到试玩原图');
  return deliveredFile(db,[],{id,rev:1});
}
export function completeHarborRetest(db,catalog,config,input){
  if(!config.demo||config.preset!=='game-play'||!config.modules.includes('builds'))throw new Problem(409,'请从原型试玩进入复验');
  const {id,rev,x,y}=input??{};
  if(!Number.isSafeInteger(rev)||!Number.isInteger(x)||!Number.isInteger(y)||x<194||x>210||y<58||y>86)throw new Problem(400,'请先走到仓库门');
  candidateScene(db,id,rev);
  return save(db,catalog,{id,kind:'tasks',expected:rev,requestId:'harbor-pass:'+id+':'+rev,patch:{state:'已完成'}},{harborRetest:true});
}
export function candidateScene(db,id,rev){
  feedbackSource(db,id);
  const row=read(db,id,Number(rev));
  if(!row||!['待确认','已完成'].includes(row.state)||!row.artifact?.name.endsWith('.json'))throw new Problem(409,'等待交回可试玩的码头 JSON');
  try{
    const value=deliveredFile(db,[],{id,rev});
    return readHarborBuild(JSON.parse(Buffer.from(value.bytes).toString('utf8')));
  }catch(error){if(error instanceof Problem)throw error;throw new Problem(422,'交回文件无法用于码头复验');}
}
