// Offline protocol smoke test. No turn/start, user profile or existing threads.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import {openGroupTools} from '../custom/server/modules/bigacli/group-tools.js';
const dir=await mkdtemp(join(tmpdir(),'group-mcp-'));
const server=await openGroupTools(()=>({ok:true}));
const child=spawn(process.argv[2]||'codex',['app-server'],{env:{...process.env,CODEX_HOME:dir,USERPROFILE:dir,HOME:dir},cwd:dir,windowsHide:true});
const lines=createInterface({input:child.stdout});
let next=0;
const pending=new Map();
lines.on('line',raw=>{
  const x=JSON.parse(raw);
  if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id)}
});
function rpc(method,params){
  const id=++next;
  return new Promise((resolve,reject)=>{
    pending.set(id,x=>x.error?reject(Error(x.error.message)):resolve(x.result));
    child.stdin.write(JSON.stringify({id,method,params})+'\n');
  });
}
const timer=setTimeout(()=>{child.kill();process.exitCode=1},25000);
try{
  await rpc('initialize',{clientInfo:{name:'bigacli',version:'1'},capabilities:{experimentalApi:true}});
  child.stdin.write('{"method":"initialized"}\n');
  const {thread}=await rpc('thread/start',{ephemeral:true,cwd:dir,config:{'mcp_servers.bigacli-group':server.config}});
  let match;
  for(let i=0;i<8&&!match;i++){
    const result=await rpc('mcpServerStatus/list',{threadId:thread.id});
    match=result.data.find(x=>x.name==='bigacli-group'&&x.tools.group_post);
    if(!match)await new Promise(r=>setTimeout(r,500));
  }
  assert(match?.tools.group_history,'MCP tools missing');
  console.log('Codex registered',Object.keys(match.tools));
}finally{
  clearTimeout(timer);lines.close();server.close();child.stdin.end();
  await new Promise(resolve=>{child.once('close',resolve);setTimeout(()=>child.kill(),2000).unref()});
  await rm(dir,{recursive:true,force:true,maxRetries:3});
}
