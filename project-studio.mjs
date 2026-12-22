import {readStudioAssets,boundProjectFile} from './studio-assets.mjs';
import http from 'node:http';
import {randomBytes,createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,mkdirSync,realpathSync,existsSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {resolve,join,relative,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bindWorkspaceSources,workspaceSnapshot,workspaceSource,workspaceRecord} from './workspace-model.mjs';
import {nativeBuild,nativeMedia} from './native-source.mjs';
import {nativePreview} from './native-preview.mjs';
const home=dirname(fileURLToPath(import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
export function saveStudioPreferences(file,input){
 if(typeof input.requestId!=='string'||!input.requestId||input.requestId.length>120||!input.data||typeof input.data!=='object'||Array.isArray(input.data))throw Error('配置或请求身份格式错误');
 let lock;try{lock=openSync(file+'.lock','wx');}catch{throw Error('另一个实例正在保存配置，请稍后重试；异常退出后沿维护入口核锁');}
 try{const current=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{revision:0,data:{},receipts:{}},fingerprint=hash(Buffer.from(JSON.stringify(input.data))),prior=Object.hasOwn(current.receipts,input.requestId)?current.receipts[input.requestId]:null;
  if(prior){if(prior.fingerprint&&prior.fingerprint!==fingerprint)throw Error('相同请求身份不能用于不同配置');return prior.result??prior;}
  if(input.expected!==current.revision)throw Error('配置已被另一页面修改，请重载后保存');const next={revision:current.revision+1,data:input.data},receipts={...current.receipts,[input.requestId]:{fingerprint,result:next}};if(Object.keys(receipts).length>50)delete receipts[Object.keys(receipts)[0]];
  const tmp=file+'.'+randomUUID()+'.tmp';writeFileSync(tmp,JSON.stringify({...next,receipts},null,2));renameSync(tmp,file);return next;
 }finally{closeSync(lock);unlinkSync(file+'.lock');}
}
export function motionBinding(project,contractFile){
 const raw=readFileSync(contractFile),contract=JSON.parse(raw),workspace=resolve(project,'../..');
 if(contract.schema_version!==1||!Array.isArray(contract.types)||!Array.isArray(contract.presets))throw Error('动作合同格式不可用');
 for(const id of ['runtime','compiler','body'])if(!contract.files?.[id])throw Error('动作合同缺少必要输入：'+id);
 const declared=Object.keys(contract.files);if(declared.some(id=>!/^[a-z][a-z0-9_-]{0,60}$/.test(id)))throw Error('输入身份非法');
 const modules=contract.module_inputs??[];if(!Array.isArray(modules)||modules.some(id=>!contract.files[id]||contract.files[id].kind!=='module'||['runtime','compiler','body'].includes(id)))throw Error('模块依赖必须明确登记');
 const files=Object.fromEntries(declared.map(id=>[id,boundProjectFile(project,contract.files[id])]));
 if(!readFileSync(contractFile).equals(raw))throw Error('合同读取期间变化，请重试');return {contract,binding:hash(raw),files};
}
export function inspectProjectStudio(config){
 try{const assets=readStudioAssets(config.project,config.catalogFile,config.contractFile),bindings=assets.assets.map(a=>{for(const r of a.resources||[])boundProjectFile(config.project,r);return motionBinding(config.project,a.contractFile);}),binding=bindings[0],module=workspaceSnapshot(bindWorkspaceSources(config.root)).modules.find(m=>m.id===config.sourceId);if(!module?.available)throw Error('已登记的项目来源不可读');for(const file of['build/three.module.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/controls/OrbitControls.js','examples/jsm/utils/BufferGeometryUtils.js'])readFileSync(join(config.threeRoot,file));const stateFile=join(config.root,'workbench/.private/studio-state.json');if(existsSync(stateFile+'.lock'))throw Error('存在保存锁，请按维护入口确认原实例');if(existsSync(stateFile)){const state=JSON.parse(readFileSync(stateFile,'utf8'));if(!Number.isSafeInteger(state.revision)||state.revision<0||!state.data||!state.receipts)throw Error('工作台配置结构损坏');}return {ok:true,revision:binding.contract.revision,binding:binding.binding,checks:['registered_source','catalog_contracts_and_all_declared_input_hashes','existing_renderer_files','preference_structure_and_lock'],outsideScope:['GPU渲染','动作质量','主游戏与用户采用','真实收益']};}catch(error){return {ok:false,issues:[error.message],recovery:'核对原合同/原文件、来源登记及本实例保存锁，不清空历史或草稿'};}
}
export async function serveProjectStudio({root,project,sourceId,contractFile,threeRoot,ownerHref=null,catalogFile=null,reviewNotes=[],port=0,pilot=null}){
 root=realpathSync(root);project=realpathSync(project);const motion=!pilot;if(motion)threeRoot=realpathSync(threeRoot);const token=randomBytes(24).toString('hex'),stateFile=join(root,'workbench/.private/studio-state.json'),previews=new Map();mkdirSync(dirname(stateFile),{recursive:true});
 const vendor={ 'three.module.js':'build/three.module.js','three.core.js':'build/three.core.js','loaders/GLTFLoader.js':'examples/jsm/loaders/GLTFLoader.js','controls/OrbitControls.js':'examples/jsm/controls/OrbitControls.js','utils/BufferGeometryUtils.js':'examples/jsm/utils/BufferGeometryUtils.js','LICENSE':'LICENSE'};
 const vendorBindings=Object.fromEntries(Object.entries(motion?vendor:{}).filter(([,p])=>existsSync(join(threeRoot,p))).map(([id,p])=>[id,{file:join(threeRoot,p),hash:hash(readFileSync(join(threeRoot,p)))}]));
 const assets={'/animation-rig.js':['animation-rig.js','text/javascript'],'/animation-clock.mjs':['animation-clock.mjs','text/javascript'],'/studio-asset-visibility.mjs':['studio-asset-visibility.mjs','text/javascript'],'/studio':['project-studio.html','text/html'],'/studio.css':['project-studio.css','text/css'],'/studio.js':['project-studio.js','text/javascript'],'/markdown-view.js':['markdown-view.js','text/javascript'],'/marked-v17.mjs':['marked-v17.mjs','text/javascript'],'/native-link.mjs':['native-link.mjs','text/javascript']};
 const state=()=>existsSync(stateFile)?JSON.parse(readFileSync(stateFile,'utf8')):{revision:0,data:{},receipts:{}};
 const sources=()=>bindWorkspaceSources(root),source=()=>workspaceSource(sources(),sourceId);
 const assetCatalog=()=>readStudioAssets(project,catalogFile,contractFile);
 const selectedBinding=id=>{const catalog=assetCatalog(),asset=catalog.assets.find(a=>a.id===(id||catalog.default_asset));if(!asset)throw Error('资产未登记或已撤下');const b=motionBinding(project,asset.contractFile);if(b.contract.asset_id&&b.contract.asset_id!==asset.id)throw Error('资产与动作合同不符');return {...b,asset,catalog};};
 const server=http.createServer(async(req,res)=>{const host='127.0.0.1:'+server.address().port,origin='http://'+host,cookie='project_studio_'+server.address().port;
  const reply=(code,data,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; frame-src http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"+(type==='text/html'&&pilot?.role==='blade'&&['/compare','/animation-compare.html'].includes(req.url.split('?')[0])?"; media-src blob:":"")});res.end(type==='application/json'&&!Buffer.isBuffer(data)?JSON.stringify(data):data);};
  try{if(req.headers.host!==host)throw Error('仅允许本机入口');const url=new URL(req.url,origin);if(req.method==='GET'&&url.pathname==='/open'&&url.searchParams.get('key')===token){res.writeHead(303,{Location:pilot?pilot.destination(url,{source,selectedBinding}):'/studio','Set-Cookie':cookie+'='+token+'; Path=/; HttpOnly; SameSite=Lax','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end();}if(!(req.headers.cookie??'').split(';').map(x=>x.trim()).includes(cookie+'='+token))return reply(403,{error:'请从启动器打开本机入口'});
   if(pilot){
    if(req.method==='GET'&&pilot.files.has(url.pathname)){
     const [name,mime]=pilot.files.get(url.pathname);
     return reply(200,readFileSync(join(home,name)),mime);
    }
    if(req.method==='GET'&&url.pathname==='/api/pilot')return reply(200,await pilot.get(url,{source,assetCatalog,selectedBinding}));
    if(!motion&&pilot.role==='ideas'&&url.pathname==='/api/preview')return reply(404,{error:'此项目未开通该入口'});
    if(!motion&&!['/api/project','/api/record','/api/native-media','/markdown-view.js','/marked-v17.mjs','/native-link.mjs','/api/preview','/api/pilot'].includes(url.pathname))return reply(404,{error:'此项目未开通该入口'});
   }
   if(req.method==='GET'&&Object.hasOwn(assets,url.pathname)){const [file,type]=assets[url.pathname];return reply(200,readFileSync(join(home,file)),type);}
   if(req.method==='GET'&&url.pathname.startsWith('/vendor/')){const row=vendorBindings[url.pathname.slice(8)];if(!Object.hasOwn(vendorBindings,url.pathname.slice(8)))return reply(404,{error:'未登记依赖'});const bytes=readFileSync(row.file);if(hash(bytes)!==row.hash)throw Error('渲染依赖已改变，请重启核对');return reply(200,bytes,url.pathname.endsWith('LICENSE')?'text/plain':'text/javascript');}
   if(req.method==='GET'&&url.pathname==='/api/assets'){const c=assetCatalog();return reply(200,{...c,assets:c.assets.map(({contractFile,...a})=>({...a,reviewNotes:reviewNotes.filter(n=>n.assetId===a.id&&n.contractSha256===a.contract?.sha256)}))});}
   if(req.method==='GET'&&url.pathname==='/api/asset-resource'){const c=assetCatalog(),a=c.assets.find(a=>a.id===url.searchParams.get('asset')),r=a?.resources.find(r=>r.id===url.searchParams.get('id'));if(!r||r.sha256!==url.searchParams.get('v'))throw Error('资源未登记或版本变化');const item=boundProjectFile(project,r);if(r.kind==='image'){const png=item.bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpeg=item.bytes[0]===255&&item.bytes[1]===216;if(!png&&!jpeg)throw Error('只支持登记的PNG/JPEG原图');return reply(200,item.bytes,png?'image/png':'image/jpeg');}if(r.kind==='record')return reply(200,{text:item.bytes.toString('utf8'),sha256:r.sha256});return reply(200,item.bytes,'application/octet-stream');}
   if(req.method==='GET'&&url.pathname==='/api/contract'){const b=selectedBinding(url.searchParams.get('asset'));return reply(200,{contract:b.contract,binding:b.binding,assetId:b.asset.id,catalogBinding:b.catalog.binding,rendererVersion:JSON.parse(readFileSync(join(threeRoot,'package.json'))).version});}
   if(req.method==='GET'&&url.pathname.startsWith('/motion/')){const b=selectedBinding(url.searchParams.get('asset'));if(url.searchParams.get('v')!==b.binding)return reply(409,{error:'动作已有新候选，请重新载入合同'});const id=url.pathname.slice(8).replace(/\.(mjs|glb|json)$/,'');if(!Object.hasOwn(b.files,id))return reply(404,{error:'未登记输入'});return reply(200,b.files[id].bytes,id==='body'?'model/gltf-binary':b.contract.files[id].kind==='module'||id==='runtime'?'text/javascript':'application/json');}
   if(req.method==='GET'&&url.pathname==='/api/project'){const module=workspaceSnapshot(sources()).modules.find(m=>m.id===sourceId);return reply(200,{...module,studio:{ownerHref:/^codex:\/\/threads\/[a-f0-9-]{36}$/.test(ownerHref||'')?ownerHref:null}});}
   if(req.method==='GET'&&url.pathname==='/api/record')return reply(200,workspaceRecord(sources(),sourceId,url.searchParams.get('id'),url.searchParams.get('rev')||undefined));
   if(req.method==='GET'&&url.pathname==='/api/native-media'){const item=nativeMedia(source(),url.searchParams.get('id'),url.searchParams.get('rev'),url.searchParams.get('href'));return reply(200,item.bytes,item.type);}
   if(req.method==='GET'&&url.pathname==='/api/preferences')return reply(200,state());
   if(req.method==='POST'){if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{error:'写入需要本机原页面'});req.setEncoding('utf8');let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>256000)return reply(413,{error:'输入过大'});}const input=JSON.parse(raw||'{}');
    if(pilot&&url.pathname==='/api/pilot')return reply(200,await pilot.post(input,{source,assetCatalog,selectedBinding}));
    if(url.pathname==='/api/preferences')return reply(200,saveStudioPreferences(stateFile,input));
    if(url.pathname==='/api/preview'){const b=nativeBuild(source());if(input.hash!==b.hash)return reply(409,{error:'主游戏版本变化，请刷新'});if(!previews.has(b.hash)){if(previews.size>=3)throw Error('请重启工作台释放旧预览');previews.set(b.hash,await nativePreview(origin,b.bytes));}return reply(200,{url:previews.get(b.hash).url,id:b.id,hash:b.hash});}
   }return reply(404,{error:'入口未登记'});
  }catch(error){reply(409,{error:error.message});}
 });await new Promise((r,j)=>{server.once('error',j);server.listen(port,'127.0.0.1',r);});return {url:`http://127.0.0.1:${server.address().port}/open?key=${token}`,server,vendorBindings,async close(){for(const p of previews.values()){p.server.closeAllConnections();p.server.close();}server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
