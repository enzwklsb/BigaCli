import {privateTranscriptFilter} from '../custom/server/modules/bigacli/group-transcript.js';
import assert from 'node:assert/strict';
import {GroupEngine,newGroup} from '../custom/server/modules/bigacli/group-engine.js';
import {openGroupTools} from '../custom/server/modules/bigacli/group-tools.js';

let now=1000, decisions=[], calls=[], reviewCount=0, soft=0,hard=0, release;
const g=newGroup(1,'Group');
g.members=['A','B','C'].map(id=>({id,name:id}));
const engine=new GroupEngine({now:()=>now,save:()=>{},review:async()=>{
  reviewCount++;return {decision:decisions.shift()||'continue',reason:'test'};
},run:async(g,m,job,text,tool)=>{
  calls.push([m.id,JSON.parse(text)]);
  if(m.id==='A'&&calls.length===1){
    assert.equal(tool('group_history',{query:'requirement'}).length,1);
    const files=tool('group_files',{query:'TEST',author:'user'});
    assert.equal(files[0].attachments[0].path,'/uploads/test.pdf');
    assert.deepEqual(tool('group_history',{number:1}).attachments,files[0].attachments);
    assert.deepEqual(tool('group_history',{})[0].attachments,files[0].attachments);
    assert.deepEqual(tool('group_files',{before:1}),[]);
    const post={text:'Run suite',to:['B'],key:'handoff'};
    const result=tool('group_post',post);
    assert.deepEqual(tool('group_post',post),result);
    assert.throws(()=>tool('group_post',{...post,key:'other',to:['outside']}));
  }else if(m.id==='B'&&JSON.parse(text).incoming.some(x=>x.from==='A')){
    now+=3600001;
    tool('group_post',{text:'Results',key:'result',to:['A']});
  }
  return {text:'done'};
}});
const user=(text,to=[],key=text)=>engine.post(g,'user',{text,to,key});
engine.post(g,'user',{text:'original requirement',key:'original',attachments:[{name:'Test.pdf',path:'/uploads/test.pdf'}]});
await engine.tick(g);assert.equal(calls.length,0);
for(let n=0;n<5;n++){user('line '+n,['A','B']);now+=2500;await engine.tick(g)}
assert.equal(calls.length,0);now+=501;
await engine.tick(g);await engine.tick(g);await engine.tick(g);
assert.equal(calls[0][1].incoming.length,5);
assert.deepEqual(calls[1][1].incoming.map(m=>m.from),['user','user','user','user','user','A']);
assert.deepEqual(calls.map(c=>c[0]),['A','B','A']);
assert.equal(reviewCount,0);
assert.equal(g.pending.length,0);
assert.throws(()=>user('test',['X']));
const server=await openGroupTools((name,args)=>({name,args}));
try{
 const r=await fetch(server.config.url,{method:'POST',body:JSON.stringify({id:1,method:'tools/list'})});
 assert.deepEqual((await r.json()).result.tools.map(x=>x.name),['group_history','group_files','group_post']);
 assert.equal((await fetch(server.config.url,{method:'POST',headers:{Origin:'https://invalid.test'}})).status,403);
}finally{server.close()}
engine.run=async(g,m,job)=>{
 job.soft=()=>soft++;job.hard=()=>hard++;
 await new Promise(resolve=>{release=resolve});
 return {text:'checkpoint'};
};
user('work',['A']);now+=3100;const working=engine.tick(g);
for(let n=0;n<3;n++)engine.post(g,'B',{text:'repeat',to:['A'],key:'repeat'+n});
decisions=['pause','interrupt'];
await engine.tick(g);await Promise.resolve();assert.equal(soft,1);assert(g.paused);
now+=3600000;await engine.tick(g);assert.equal(hard,0);
assert.throws(()=>engine.resume(g));
for(let i=0;i<3;i++)engine.running.get('A').onActivity('loop');
await engine.tick(g);assert.equal(hard,1);
release();await working;assert.equal(g.active.length,0);assert(g.pending[0].checkpoint);
engine.resume(g);assert(!g.paused);
engine.run=async()=>({busy:true});
await engine.tick(g);assert(g.pending.length>=1);
engine.review=async()=>{throw Error('offline')};g.check=true;await engine.tick(g);assert(g.paused);
const second=newGroup(1,'Second');
second.members=g.members;
engine.run=async(g,m,job)=>{if(m.id==='B')throw Error('offline');return {text:'ok'}};
engine.post(second,'user',{text:'test',to:['A','B'],key:'test'});
now+=3100;
await engine.tick(second);
assert(!second.paused);
assert(second.pending[0].blocked);
assert(second.messages.some(m=>m.text==='ok'));
assert(second.messages.some(m=>m.text.includes('offline')));
assert.equal(engine.running.size,0);
// The furniture trial: guidance read during work, new delivery still wakes the reviewer.
const trial=newGroup(1,'Trial');
trial.members=['A','B'].map(id=>({id,name:id}));
const send=(from,text,to)=>engine.post(trial,from,{text,key:text,to});
const batches=[];
engine.run=async(g,m,job,text,tool)=>{
  const input=JSON.parse(text);
  batches.push(input.incoming.map(m=>m.n));
  if(batches.length===1){
    send('B','teach',['A']);
    assert.throws(()=>tool('group_post',{text:'bad',key:'bad',handled:[2]}));
    tool('group_history',{number:2});
    send('user','extra',['A','B']);
    tool('group_history',{});
    tool('group_post',{text:'guide',key:'guide',to:['B'],handled:[2]});
    now+=60000;
    send('B','delivery',['A']);
  }else if(m.id==='A'){
    assert(!input.background.some(m=>m.n===1));
    assert.equal(tool('group_history',{number:1}).text,'start');
  }
  return {text:'[NO_REPLY]'};
};
send('user','start',['A']);now+=3100;
await engine.tick(trial);
await engine.tick(trial);
assert.deepEqual(batches,[[1],[3,5],[3,4]]);
assert.equal(trial.messages.length,5);
assert.equal(trial.pending.length,0);
// Private history and search omit complete group turns, not just their prompts.
const visible=privateTranscriptFilter();
const event=(type,payload={})=>visible({type:'event_msg',payload:{type,...payload}});
const envelope='[BigaCli Group] '+JSON.stringify({group:'team',self:'A',members:g.members,incoming:[{text:'test'}]});
assert(event('user_message',{message:'[BigaCli Group] plain private text'}));
assert(event('task_started',{turn_id:'group'}));
assert(!event('user_message',{message:envelope+'\n\n<files_input>\nx\n</files_input>'}));
assert(!visible({type:'response_item',payload:{type:'function_call'}}));
assert(!event('agent_message',{message:'group response'}));
assert(event('token_count'));
assert(event('task_started',{turn_id:'private'}));
assert(event('user_message',{message:'private'}));
assert(event('task_started',{turn_id:'new-group'}));
assert(!visible({type:'response_item',payload:{role:'user',type:'message',content:[{text:envelope}]}}));
assert(!visible({type:'response_item',payload:{role:'assistant',type:'message',content:[{text:'handoff'}]}}));
assert(event('turn_aborted'));
assert(event('user_message',{message:'private after interrupt'}));
assert(!event('user_message',{message:envelope}));
assert(!event('user_message',{message:'[BigaCli] Group paused. Stop.'}));
assert(event('user_message',{message:'next private prompt without a turn id'}));
console.log('Group routing, delayed handoff, review, scoped pause and MCP checks passed');
