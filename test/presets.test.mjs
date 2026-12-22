import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {catalog,externalTarget} from '../instance.mjs';
import fs from 'node:fs';import path from 'node:path';
import assert from 'node:assert/strict';
const root=fs.mkdtempSync(path.join(tmpdir(),'check-'));
try{
 assert.throws(()=>externalTarget(path.join(import.meta.dirname,'..','nested','my-project')),/程序目录之外/);
 for(const k of Object.keys(catalog.presets)){
 const dst=path.join(root,k);
 for(const args of [['cli.mjs','install',dst,'--preset',k],[path.join(dst,'workbench/start.mjs'),'capabilities',dst]]){
 const r=spawnSync(process.execPath,args,{cwd:path.join(import.meta.dirname,'..'),encoding:'utf8',timeout:12000});
 assert.equal(r.status,0,r.stderr);assert.doesNotThrow(()=>JSON.parse(r.stdout))}
 console.log(k,'ok')}
}finally{fs.rmSync(root,{recursive:true})}
