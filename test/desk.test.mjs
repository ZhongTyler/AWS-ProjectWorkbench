import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {library} from '../AnimationWB/library.mjs';
import {createLookup} from '../AnimationWB/studio/lookup.mjs';
import {sideFor} from '../AnimationWB/studio/binding.mjs';
import {notebook} from '../home/notebook.mjs';
import {postOffice} from '../home/post.mjs';
import {openDesk} from '../desk.mjs';
import {motion} from '../AnimationWB/desk.mjs';
import {landing,examples} from '../home/landing.mjs';
const temp=t=>{const d=mkdtempSync(join(tmpdir(),'desk-'));t.after(()=>rmSync(d,{recursive:true,force:true}));return d};
test('home routes are local and escape user text',()=>{
 assert.throws(()=>landing(examples,{motion:'//invalid'}));
 assert.match(landing([{name:'<test>',cards:[['motion','x','y']]}],{motion:'/desk/motion'}),/&lt;test&gt;/);
});
test('versioned contact frames, duplicate GLBs and invalid inputs',t=>{
 const file=fileURLToPath(new URL('../AnimationWB/desk/keeper.glb',import.meta.url));
 const {data,media,events}=library([file,file]);
 assert.equal(media.size,1);assert.equal(data.rows.filter(x=>x.clipIndex!=null).length,8);
 const r=data.rows.find(r=>r.id==='relay'),lookup=createLookup(data,events);
 assert.deepEqual(lookup.markers(sideFor(r)).map(x=>x.frame),[60,132,132]);
 r.signature='changed';assert.deepEqual(lookup.markers(sideFor(r)),[]);
 const bad=join(temp(t),'bad.glb');writeFileSync(bad,'invalid');assert.throws(()=>library([bad]));
});
test('personal actions require authentication and stale edits cannot overwrite a saved profile',async t=>{
 const app=await motion(temp(t));
 try{
  const u=new URL(app.url),base=u.origin;
  assert.equal((await fetch(base+'/me')).status,403);
  const post=(path,obj,cookie='')=>fetch(base+path,{method:'POST',headers:{origin:base,'content-type':'application/json',cookie},body:JSON.stringify(obj)});
  const r=await post('/session',{key:u.hash.split('=')[1]}),cookie=r.headers.get('set-cookie').split(';')[0];
  const state=await (await fetch(base+'/me',{headers:{cookie}})).json();
  state.stars.push('signal');
  assert.equal((await post('/me',state,cookie)).status,200);
  assert.equal((await post('/me',state,cookie)).status,409);
  assert.equal((await post('/transfer',{kind:'selection',refs:[{id:'signal',hash:'stale'}]},cookie)).status,400);
 }finally{app.server.closeAllConnections();app.server.close()}
});
test('registered game and discussion sources reopen without sample provisioning or source edits',async t=>{
 const base=temp(t);
 for(const [spawn,dir,doc,role] of [[notebook,'notebook','discussion-source/workspace/sessions/index.json','ideas'],[postOffice,'post-desk','post-source/project-state.json','wind']]){
  const seed=await spawn(base);await seed.close();
  const file=join(base,doc),original=readFileSync(file),root=join(base,dir);
  await assert.rejects(openDesk(root,'missing'));
  const app=await openDesk(root);
  try{
   const first=await fetch(app.url,{redirect:'manual'});
   const cookie=first.headers.get('set-cookie').split(';')[0];
   const info=await (await fetch(new URL('/api/pilot?read=about',app.url),{headers:{cookie}})).json();
   assert.equal(info.role,role);assert.ok(!info.example);
   assert.deepEqual(readFileSync(file),original);
  }finally{await app.close()}
 }
});
import {install} from '../instance.mjs';
import {planWorkspaceSources,applyWorkspaceSources} from '../workspace-registry.mjs';
import {mkdirSync} from 'node:fs';
test('developer view reads registered filenames before the first build, separate from blind play',async t=>{
 const base=temp(t),source=join(base,'game'),root=join(base,'review');
 mkdirSync(source);mkdirSync(root);
 writeFileSync(join(source,'project-state.json'),JSON.stringify({schema_version:2,project_name:'试验场',stage:'draft',issues:[]}));
 writeFileSync(join(source,'design-baseline.md'),'# 登记的设计\n\n先检查方向。');
 writeFileSync(join(source,'decisions-and-issues.md'),'# 取舍记录');
 writeFileSync(join(source,'other.md'),'不应读取');
 install(root,'game-play',{title:'试验场'});
 applyWorkspaceSources(root,planWorkspaceSources(root,{sources:[{adapter:'html-demo',title:'试验场',owner:'开发者',path:source,write:false}]}));
 for(const projectView of [false,true]){
  const app=await openDesk(root,undefined,{projectView});
  try{
   const first=await fetch(app.url,{redirect:'manual'});
   const cookie=first.headers.get('set-cookie').split(';')[0];
   const get=async path=>{const r=await fetch(new URL(path,app.url),{headers:{cookie}});assert.equal(r.status,200);return r.json()};
   const about=await get('/api/pilot?read=about');
   assert.equal(about.projectView,projectView);assert.equal(about.facts.known,false);
   const docs=(await get('/api/project')).documents.map(d=>d.id);
   assert.ok(docs.includes('design-baseline.md'));assert.ok(!docs.includes('other.md'));
   assert.equal((await get('/api/record?id=design-baseline.md')).note,'# 登记的设计\n\n先检查方向。');
  }finally{await app.close()}
 }
});
