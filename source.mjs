import { readFileSync,existsSync,realpathSync } from 'node:fs';
import { join,resolve,relative,isAbsolute,sep } from 'node:path';
import {discussionBinding,readDiscussions} from './native-discussion.mjs';
import { createHash } from 'node:crypto';
function local(root,path){
  const full=realpathSync(resolve(root,path)), rel=relative(realpathSync(root),full);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw Error('原资料路径超出项目');
  return full;
}
function json(root,path){return JSON.parse(readFileSync(local(root,path),'utf8').replace(/^\uFEFF/,''));}
export function projectView(root,detail,access={owner:true,ids:[]}){
  const selected=json(root,'builds/current.json'),state=json(root,'project-state.json');
  const artifact=readFileSync(local(root,selected.artifact.file));
  const hash=createHash('sha256').update(artifact).digest('hex');
  let records=[];
  if(existsSync(join(root,'docs/brainstorm/index.json'))&&(access.owner||access.ids.length)){
    const binding=discussionBinding(root,join(root,'docs/brainstorm'),access.ids,access.owner);
    const snapshot=readDiscussions(binding);
    records=snapshot.sessions;
    if(detail){const {record}=readDiscussions(binding,detail);records=records.map(r=>r.id===detail?record:r);}
  }
  return {title:state.project_name,entry:readFileSync(local(root,'project-entry.md'),'utf8'),build:selected.id,artifact:selected.artifact.file,actualHash:hash,matched:hash===selected.artifact.sha256&&hash===state.build?.artifact?.sha256&&selected.id===state.build?.id,recognition:state.recognition?.status,sessions:records};
}
