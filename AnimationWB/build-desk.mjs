import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildSync} from 'esbuild';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createHash} from 'node:crypto';
buildSync({entryPoints:['studio/app.js'],alias:{'awb-clock':resolve('../animation-clock.mjs')},bundle:true,format:'iife',target:'chrome111',outfile:'desk/app.js',minify:true,legalComments:'eof'});
writeFileSync('desk/ui.css',['base','panels','mobile','tune'].map(x=>readFileSync('studio/'+x+'.css','utf8')).join('\n'));
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(v=>{this.result=v;this.onloadend()})}};
const root=new T.Group();
const joint=(name,p,x,y,z)=>{const o=new T.Group();o.name=name;p.add(o);o.position.set(x,y,z);return o};
function block(p,color,w,h,d,x,y,z){
 const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.61}));
 o.position.set(x,y,z);p.add(o);
}
const gold=0xf6ad42,blue=0x20516b,black=0x193044,white=0xfbf4df;
const body=joint('Torso',root,0,1,0);
block(body,blue,.59,.69,.36,0,.32,0);
block(body,gold,.61,.09,.38,0,.46,0);
block(body,white,.51,.41,.41,0,.91,0);
block(body,black,.55,.19,.46,0,.91,.02);
block(body,gold,.36,.06,.05,0,.91,.25);
block(body,blue,.59,.1,.52,0,1.14,0);
for(const side of [-1,1]){
 const k=side===1?'Right':'Left',leg=joint(k+'Leg',body,side*.17,0,0);
 block(leg,black,.245,.82,.28,0,-.42,0);
 block(leg,blue,.26,.19,.41,0,-.90,.06);
 const arm=joint(k+'Arm',body,side*.44,.59,0);
 block(arm,blue,.21,.62,.25,0,-.27,0);
 block(arm,gold,.25,.25,.28,0,-.68,0);
 if(side===1){const h=joint('Handle',arm,0,-.68,0);block(h,black,.07,.07,1.05,0,0,.31);block(h,gold,.4,.34,.29,0,0,.85);}
}
const definitions=[
 ['signal','举锤示意','表演',[0,1.1,2.6,2.2,2.6,0],'sea'],
 ['strike','下击','进攻',[0,.35,2.97,1.02,.78,0],'amber'],
 ['hold','警戒','防御',[0,1.5,1.7,1.65,1.72,0],'ocean'],
 ['step','迈步','移动',[0,.36,0,-.36,0,.36],'iris'],
 ['bow','回礼','表演',[0,.24,.45,.5,.24,0],'rust'],
 ['rest','呼吸','待机',[0,.05,.09,.06,.04,0],'sand'],
 ['grip','短握 · 下击','进攻',[0,.35,2.97,1.02,.78,0],'ember'],
 ['relay','左右手接力','表演',[0,1.57,1.57,1.57,1.57,0],'ocean']];
const clips=definitions.map(([id,,,angles])=>{
 const track=(name,values)=>new T.QuaternionKeyframeTrack(name+'.quaternion',[0,.3,.72,.94,1.25,1.8],values.flatMap(v=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-v).toArray()));
 const controls=[];
 if(id==='relay'){
  // Both hands remain level. The hammer moves ballistically between them.
  const times=[],positions=[];
  for(let j=0;j<=72;j++){
   const u=j/72;times.push(.5+j/120);positions.push(-.88*u,-.68,-4.905*.36*u*(1-u));
  }
  controls.push(new T.VectorKeyframeTrack('Handle.position',times,positions));
 }else if(id==='grip')controls.push(new T.VectorKeyframeTrack('Handle.position',[0,1.8],[0,-.68,-.28,0,-.68,-.28]));
 return new T.AnimationClip(id,1.8,[...controls,track('RightArm',angles),track('LeftArm',id==='relay'?angles:angles.map(v=>v*(id==='hold'?1:-.45))),track('Torso',angles.map(v=>v*(id==='bow'?-1.4:-.08))),...['RightLeg','LeftLeg'].map((k,i)=>track(k,angles.map(v=>id==='step'?v*(i?1:-1):0)))])
});
const bytes=Buffer.from(await new GLTFExporter().parseAsync(root,{binary:true,animations:clips}));
writeFileSync('desk/keeper.glb',bytes);
const signature=createHash('sha256').update(bytes).digest('hex');
const rows=definitions.map(([id,name,type,,tone],i)=>({id,name,kind:'clip',family:'hero',clip:id,type,tone,tags:[name,'灯塔'],yaw:35,key:'keeper',signature,ref:'keeper-'+id,source:'雾港信号',duration:1.8,body:'人形',scope:'项目候选',models:['hero'],weapon:'重锤',pack:'灯塔守卫',inProject:true,pose:[.42,.51,.72,.21,.4,.55,.51,.445][i],group:[]}));
writeFileSync('desk/data.js','window.AWB='+JSON.stringify({title:'雾港信号',rows,fonts:{hero:'灯塔守卫'},targets:{},projectAssets:{},routes:{},unavailable:[],rigs:{hero:['hero']}})+';');

import {sideKey,sideFor,receiptFor} from './studio/binding.mjs';
const events=Object.fromEntries(rows.map(row=>{
 const side=sideFor(row);
 return [sideKey(side),{duration:clips.find(c=>c.name===row.clip).duration,events:row.id==='relay'?[{frame:60,type:'release'},{frame:132,type:'catch'},{frame:132,type:'relayClose',consumed:true}]:['grip','strike'].includes(row.id)?[{frame:36,type:'start'},{frame:86,type:'swing'}]:[],stamp:receiptFor(row,side,{projectAssets:{}})}]
}));
writeFileSync('desk/events.js','window.AWBEVENTS='+JSON.stringify(events)+';');
