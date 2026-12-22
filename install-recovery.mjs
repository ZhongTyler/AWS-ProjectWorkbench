import {DatabaseSync} from 'node:sqlite';
import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Problem} from './store.mjs';

const journalName='.install.sqlite';
function transaction(db,work){
  db.exec('BEGIN IMMEDIATE');
  try{const result=work();db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}
}
export function installJournal(root,proposal,work){
  const dir=join(root,'workbench'),journal=join(dir,journalName);
  mkdirSync(dir,{recursive:true});
  if(!lstatSync(dir).isDirectory())throw new Problem(409,'工作台目录需要是项目内的普通目录');
  if((readdirSync(dir).length||existsSync(join(root,'project-data','workbench.sqlite')))&&!existsSync(journal)){
    throw new Problem(409,'目录已有资料，请核对恢复入口');
  }
  if(existsSync(journal)&&!lstatSync(journal).isFile())throw new Problem(409,'安装记录不是普通文件');
  const db=new DatabaseSync(journal);
  try{
    db.exec('PRAGMA busy_timeout=10000');
    const config=transaction(db,()=>{
      db.exec('CREATE TABLE IF NOT EXISTS installation (id INTEGER PRIMARY KEY CHECK(id=1),config TEXT NOT NULL)');
      const row=db.prepare('SELECT config FROM installation WHERE id=1').get();
      if(row){
        const pinned=JSON.parse(row.config);
        if(pinned.setup.preview!==proposal.setup.preview)throw new Problem(409,'此安装未收尾，请按原模板和原预览重试');
        return pinned;
      }
      if(readdirSync(dir).some(name=>![journalName,journalName+'-journal'].includes(name))||existsSync(join(root,'project-data','workbench.sqlite'))){
        throw new Problem(409,'安装起点有其他资料，请核对恢复入口');
      }
      db.prepare('INSERT INTO installation VALUES(1,?)').run(JSON.stringify(proposal));return proposal;
    });
    return transaction(db,()=>work(config));
  }finally{db.close();}
}
export function putInstallFile(dir,name,bytes){
  const path=join(dir,name);
  const data=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
  if(existsSync(path)){
    if(lstatSync(path).isFile()&&readFileSync(path).equals(data))return;
    throw new Problem(409,'安装期间文件已变动，请保全并核对：'+path);
  }
  const tmp=join(dir,'.'+randomUUID()+'.install-tmp');
  writeFileSync(tmp,data,{flag:'wx'});renameSync(tmp,path);
}
