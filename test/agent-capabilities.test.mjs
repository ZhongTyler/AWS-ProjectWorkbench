import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {install,switchPreset,loadConfig} from '../instance.mjs';
import {validateAgentCapabilities} from '../agent-capabilities.mjs';
import {planWorkspaceSources,applyWorkspaceSources} from '../workspace-registry.mjs';
const cli=(root,command,args=[],input)=>{const result=spawnSync(process.execPath,[join(root,'workbench/start.mjs'),command,root,...args],{encoding:'utf8',windowsHide:true,input:input?JSON.stringify(input):undefined});return {code:result.status,value:result.stdout.trim()?JSON.parse(result.stdout):null,error:result.stderr};};

function scratch(t, prefix) {
 const dir = mkdtempSync(join(tmpdir(), prefix));
 t.after(() => rmSync(dir, {recursive: true, force: true}));
 return dir;
}

test('installed discovery keeps scope and separates configuration from business writes',t=>{
 const root=scratch(t, 'wb-discovery-');
 install(root,'standard');
 const get=(...args)=>cli(root,'capabilities',args);
 const full=get().value, summary=get('--summary').value;
 assert.equal(summary.view,'summary');
 for(const key of Object.keys(full).filter(k=>!['commands','recordInterface'].includes(k)))assert.deepEqual(summary[key],full[key]);
 assert.deepEqual(summary.commands,full.commands.map(({description,args,input,preconditions,documentation,...rest})=>rest));
 assert.ok(JSON.stringify(summary).length<JSON.stringify(full).length);
 for(const name of ['feedback-return','workspace-open-directory','export-file','workspace-atlas-review']){
  assert.deepEqual(get('--command',name).value.command,full.commands.find(c=>c.command===name));
 }
 const config=get('--command','workspace-sources-apply').value;
 assert.equal(config.view,'sourceManagement');
 assert.deepEqual(config.sourceManagement,full.sourceManagement);
 for(const args of [['--command','feedback'],['--command'],['--summary','extra']])assert.equal(get(...args).code,1);
 const invalid=structuredClone(full);
 invalid.commands[0].effect='unknown';
 assert.throws(()=>validateAgentCapabilities(invalid,loadConfig(root)));
 assert.deepEqual(get().value,full);
 switchPreset(root,'blank','standard');
 assert.equal(get('--command','deliver').value.command.supported,false);
 assert.equal(get('--summary').value.commands.find(c=>c.command==='deliver').supported,false);
});

test('read-only discovery matches the validated legacy full-list fallback',t=>{
 const root=scratch(t, 'wb-read-'), dir=scratch(t, 'wb-doc-');
 install(root,'standard');
 writeFileSync(join(dir,'NOW.md'),'# 测试');
 applyWorkspaceSources(root,planWorkspaceSources(root,{sources:[{path:dir,adapter:'documents',title:'测试',owner:'测试',write:false,documents:[{id:'now',path:'NOW.md',title:'测试'}]}]}));
 const full=cli(root,'capabilities').value;
 assert.equal(full.view,undefined);
 validateAgentCapabilities(full,loadConfig(root));
 const view=cli(root,'capabilities',['--read-only']).value;
 assert.equal(view.view,'read-only');
 assert.equal(view.commands.length,16);
 assert.deepEqual(view.commands,full.commands.filter(c=>c.supported===true&&c.effect==='read'));
 assert.ok(view.commands.every(c=>Array.isArray(c.args)&&/[一-龥]/.test(c.description)));
 for(const key of ['runtime','projectId','preset','scope','authorization','modules','sourceRegistryRevision'])assert.deepEqual(view[key],full[key]);
 assert.deepEqual(view.sourceManagement,{...full.sourceManagement,commands:[]});
 assert.deepEqual(view.sources,full.sources.map(({writes,actions,writeEntry,...rest})=>rest));
 assert.equal(view.sources[0].availability,'not_probed');
 assert.equal(cli(root,'capabilities',['--read-only','save']).code,1);
 const bytes=x=>Buffer.byteLength(JSON.stringify(x));
 t.diagnostic('full='+bytes(full)+' read='+bytes(view));
 assert.ok(bytes(view)<bytes(full));
});
