import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [project,review,...files]=process.argv.slice(2);
assert(project?.trim() && review && files.length,'Usage: node handoff.mjs PROJECT REVIEW.json A.glb [B.glb ...]');
const packet=JSON.parse(readFileSync(review,'utf8'));
assert(packet.schema===1 && packet.project===project && !('models' in packet),'Select a matching project and notes-only file');
assert(Array.isArray(packet.notes) && packet.notes.length,'Empty review');
const versions=new Map();
for(const file of files){
 const b=readFileSync(file);
 assert(b.length>=20 && b.readUInt32LE()===0x46546c67 && b.readUInt32LE(4)===2 &&
   b.readUInt32LE(8)===b.length && b.readUInt32LE(16)===0x4e4f534a,'Expected a GLB 2.0 file');
 const end=20+b.readUInt32LE(12);
 assert(end<=b.length,'Incomplete GLB');
 const gltf=JSON.parse(b.toString('utf8',20,end));
 assert(Array.isArray(gltf.animations),'No GLB animations');
 versions.set(createHash('sha256').update(b).digest('hex'),gltf.animations);
}
const observations=packet.notes.map(({pair,seconds,text})=>{
 assert(Array.isArray(pair)&&pair.length===2&&Number.isFinite(seconds)&&seconds>=0&&typeof text==='string'&&text.trim(),'Invalid observation');
 const clips=pair.map(({id,index})=>{
  const list=versions.get(id);
  assert(list && Number.isSafeInteger(index) && index>=0 && index<list.length,'Missing original file or clip');
  return {sha256:id,index,name:list[index].name??''}
 });
 return {clips,seconds,text}
});
console.log(JSON.stringify({project,observations},null,2));
