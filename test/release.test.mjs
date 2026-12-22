import test from 'node:test';
import assert from 'node:assert/strict';
import {rmSync,mkdtempSync as createTemp,writeFileSync,appendFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {install,catalog,modulePlan,configure} from '../instance.mjs';
import {manifest,releasePlan,upgrade,rollback} from '../release.mjs';
import {connect,newRecord} from '../store.mjs';
import {selected} from '../start.mjs';
import {rules} from '../health.mjs';

test('release preserves overrides, isolates rollback and uses the installed stable launcher',t=>{
  const root=mkdtempSync(join(tmpdir(),'wb-release-')),wb=join(root,'workbench');
  install(root);const original=selected(root).dir, css=join(original,'style.css');
  appendFileSync(css,'\n/* baseline fixture */');
  writeFileSync(join(wb,'original-manifest.json'),JSON.stringify(manifest(original)));
  const p=releasePlan(root);assert.deepEqual(p.changes,['style.css']);assert.deepEqual(p.conflicts,[]);
  const safe=readFileSync(css);appendFileSync(css,'/* owner edit */');assert.deepEqual(releasePlan(root).conflicts,['style.css']);
  assert.throws(()=>upgrade(root,p.revision,p.target),/本地文件/);assert.equal(selected(root).state.revision,0);
  writeFileSync(css,safe);upgrade(root,p.revision,p.target);assert.notEqual(selected(root).dir,original);
  assert.throws(()=>upgrade(root,0,p.target),/过期/);
  const db=connect(root);let task;
  try{task=newRecord(db,catalog,'tasks','升级后由另一方创建');}finally{db.close();}
  rollback(root,1);assert.equal(selected(root).dir,original);assert.deepEqual(readFileSync(css),safe);
  const r=spawnSync(process.execPath,[join(wb,'start.mjs'),'read',root,task.id],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).title,task.title);
});

test('module change preview preserves disabled data and rejects stale stage configuration',t=>{
  const root=mkdtempSync(join(tmpdir(),'wb-modules-'));install(root,'standard',{demo:true});
  const preview=modulePlan(root,'standard',['tasks','links']);
  assert.deepEqual(preview.enable,['links']);assert.ok(preview.disable.includes('goals'));
  const changed=configure(root,preview);assert.equal(changed.configRevision,1);assert.throws(()=>configure(root,preview),/重新预览/);
  configure(root,modulePlan(root,'standard'));const db=connect(root);try{assert.equal(db.prepare("SELECT count(*) n FROM records WHERE kind='goals'").get().n,1);}finally{db.close();}
});

test('rollback restores the compatible manual launcher but never overwrites an owner-modified script',()=>{
 const root=mkdtempSync(join(tmpdir(),'wb-launcher-rollback-')),wb=join(root,'workbench');install(root);appendFileSync(join(selected(root).dir,'style.css'),'\n/* frozen prior fixture */');writeFileSync(join(wb,'original-manifest.json'),JSON.stringify(manifest(selected(root).dir)));const plan=releasePlan(root);upgrade(root,plan.revision,plan.target);const current=selected(root).state,cmd=join(wb,'打开工作台.cmd'),automatic=readFileSync(cmd,'utf8');assert(automatic.includes('--open'));const custom='@echo off\r\nrem project-owned custom launcher\r\n';writeFileSync(cmd,custom);assert.throws(()=>rollback(root,current.revision),/启动脚本存在项目修改/);assert.equal(readFileSync(cmd,'utf8'),custom);assert.deepEqual(selected(root).state,current);writeFileSync(cmd,automatic);rollback(root,current.revision);assert.equal(readFileSync(cmd,'utf8').includes('--open'),false);assert.deepEqual(releasePlan(root).conflicts,[]);
});

test('normal health command finds broken historical references and accepts empty project',t=>{
  const root=mkdtempSync(join(tmpdir(),'wb-health-'));install(root,'blank');
  const cli=(...a)=>spawnSync(process.execPath,[join(root,'workbench/start.mjs'),...a],{encoding:'utf8'});
  const ok=cli('health',root);assert.equal(ok.status,0,ok.stderr);assert.deepEqual(JSON.parse(ok.stdout).checks.map(check=>check.name).sort(),rules.checks.map(check=>check.id).sort());
  const db=connect(root);try{
    const source=newRecord(db,catalog,'knowledge','依据');
    const linked=newRecord(db,catalog,'tasks','复核','',[{id:source.id,rev:1}]);
    db.prepare('DELETE FROM history WHERE id=? AND rev=1').run(source.id);
    const fail=cli('health',root);assert.equal(fail.status,1,fail.stdout);
    assert.ok(JSON.parse(fail.stdout).issues.some(x=>x.check==='references'&&x.id===linked.id));
  }finally{db.close();}
});

import {after} from 'node:test';
const tempRoots=[];
function mkdtempSync(prefix){const d=createTemp(prefix);tempRoots.push(d);return d}
after(()=>{for(const d of tempRoots)rmSync(d,{recursive:true,force:true})});
