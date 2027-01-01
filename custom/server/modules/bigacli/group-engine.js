import { randomUUID } from 'node:crypto';

const invalid=()=>{throw Error('Invalid group request')};
export function clean(value,max=16000){
  if(typeof value!=='string'||!value.trim()||value.length>max)invalid();
  return value.trim();
}
export function newGroup(owner,name){
  return {id:randomUUID(),owner,name:clean(name,80),rules:'',members:[],messages:[],pending:[],active:[],
    paused:false,archived:false,updated:Date.now(),automatic:0,checks:0};
}

export class GroupEngine {
  constructor({save,run,review,now=Date.now}){
    Object.assign(this,{save,run,review,now});
    this.running=new Map();
    this.reviews=new Map();
  }
  append(g,from,text,to=[],extra={}){
    const member=g.members.find(m=>m.id===from);
    const msg={n:g.messages.length+1,at:this.now(),from,name:member?.name,text,to,...extra};
    g.messages.push(msg);
    g.updated=msg.at;
    return msg;
  }
  post(g,from,{text,to=[],reply,key,attachments=[],mentions},handled=[]){
    if(g.paused||g.archived)throw Error('Group paused');
    clean(key,120);
    const previous=g.messages.findLast(m=>m.from===from&&m.key===key);
    if(previous)return previous;
    if(!Array.isArray(to)||to.some(id=>id===from||!g.members.some(m=>m.id===id)))invalid();
    if(reply&&(!Number.isInteger(reply)||!g.messages[reply-1]))invalid();
    const targets=[...new Set(to)];
    const msg=this.append(g,from,clean(text),targets,{key,reply,attachments,mentions});
    if(handled.length){
      for(const p of g.pending)if(p.id===from&&!p.blocked&&!p.checkpoint)
        p.numbers=p.numbers.filter(n=>!handled.includes(n));
      g.pending=g.pending.filter(p=>p.numbers.length);
    }
    for(const id of targets){
      const last=g.pending.findLast(p=>p.id===id);
      if(last&&!last.blocked&&!last.checkpoint&&last.from===from&&last.numbers.length<32&&msg.at-last.first<30000){
        last.numbers.push(msg.n);
        last.due=Math.min(msg.at+(from==='user'?3000:0),last.first+30000);
      }else g.pending.push({id,from,first:msg.at,due:msg.at+(from==='user'?3000:0),numbers:[msg.n]});
    }
    if(from!=='user'&&targets.length){
      g.automatic++;
      const repeats=g.messages.slice(-10).filter(m=>m.from===from&&m.text===msg.text).length;
      if(g.automatic>=6||repeats>=3)g.check=true;
    }
    this.save(g);
    return msg;
  }
  activity(g,job,event){
    job.activity.push(event);
    if(job.activity.length>36)job.activity.shift();
    if(job.stopping){job.afterStop++;return}
    // Only repeated tool starts are candidates. A single long test has no deadline.
    if(++job.steps%8===0){
      const recent=job.activity.slice(-8).map(x=>JSON.stringify(x));
      if(new Set(recent).size<=2)g.check=true;
    }
  }
  tool(g,job,tool,args){
    if(this.running.get(job.id)!==job||!g.members.some(m=>m.id===job.id))throw Error('Member inactive');
    if(tool==='group_files'){
      const q=String(args.query||'').toLowerCase(),results=[];
      for(let i=g.messages.length-1;i>=0&&results.length<20;i--){
        const {n,from,name,attachments}=g.messages[i];
        if(!attachments?.length||n>=(args.before??Infinity)||args.author&&args.author!==from)continue;
        const matches=attachments.filter(f=>(f.name||f.path.split(/[\\/]/).pop()).toLowerCase().includes(q));
        if(matches.length)results.unshift({n,from,name,attachments:matches});
      }
      return results;
    }
    if(tool==='group_history'){
      if(args.number!==undefined){
        const m=g.messages[args.number-1],start=args.offset??0;
        if(!m||!Number.isInteger(args.number)||!Number.isInteger(start)||start<0)invalid();
        job.read.add(m.n);
        return {n:m.n,from:m.from,attachments:m.attachments,text:m.text.slice(start,start+4000),next:start+4000<m.text.length?start+4000:null};
      }
      const q=String(args.query||'').toLowerCase();
      const rows=g.messages.filter(m=>(!args.author||m.from===args.author)&&m.n<(args.before??Infinity)&&m.n>(args.after??0)&&m.text.toLowerCase().includes(q))
        .slice(-20).map(({n,from,name,text,to,reply,attachments})=>({n,from,name,attachments,text:text.slice(0,1500),truncated:text.length>1500,to,reply}));
      for(const m of rows)job.read.add(m.n);
      return rows;
    }
    if(tool!=='group_post'||job.stopping)throw Error('Stop at the current safe checkpoint');
    const handled=args.handled??[];
    if(!Array.isArray(handled)||handled.some(n=>!job.read.has(n)))invalid();
    const msg=this.post(g,job.id,{text:args.text,to:args.to,key:job.token+'/'+clean(args.key,70)},handled);
    job.last=msg.text;
    if(msg.to.length)job.delegated=true;
    return {sent:msg.n,queued:msg.to};
  }
  context(g,job){
    const direct=job.numbers.map(n=>g.messages[n-1]);
    const quotes=[...new Set(direct.filter(m=>m.reply).map(m=>g.messages[m.reply-1]))].filter(m=>!direct.includes(m));
    const start=g.members.find(m=>m.id===job.id).lastIncoming||0;
    const recent=g.messages.slice(Math.max(start,job.numbers.at(-1)-6),job.numbers.at(-1)-1)
      .filter(m=>m.from!==job.id&&!direct.includes(m)&&!quotes.includes(m));
    const describe=({n,from,name,text,to,reply,attachments})=>({n,from,name,text,to,reply,attachments});
    return JSON.stringify({group:g.name,checkpoint:job.checkpoint?'Resume from safe checkpoint. Inspect existing work first and avoid duplicate actions.':undefined,self:job.id,members:g.members.map(({id,name})=>({id,name})),rules:g.rules,
      background:recent.map(m=>({...describe(m),text:m.text.slice(0,500)})),quotes:quotes.map(describe),incoming:direct.map(describe)});
  }
  pause(g,reason){
    g.paused=true;
    g.check=false;
    this.append(g,'system',reason);
    for(const id of g.active){
      const job=this.running.get(id);
      if(job?.group!==g||job.stopping)continue;
      job.stopping=this.now();
      job.afterStop=0;
      Promise.resolve().then(()=>job.soft?.()).catch(()=>{job.noticeFailed=true});
    }
    this.save(g);
  }
  resume(g){
    if(g.active.length||this.reviews.has(g.id))throw Error('Waiting for safe stop');
    g.paused=false;g.archived=false;g.automatic=0;g.check=false;
    this.save(g);
  }
  async inspect(g,stopJob){
    const token={};
    this.reviews.set(g.id,token);
    const id=stopJob?.id||g.pending[0]?.id||g.active[0];
    try{
      const evidence={stopping:!!stopJob,subject:stopJob?.id,stopNoticeFailed:stopJob?.noticeFailed,activity:g.active.map(id=>{
          const events=this.running.get(id)?.activity.slice(-12)||[];
          // The reviewer only needs repetition patterns, not command lines or file contents.
          return {id,events:events.map(([type,detail])=>[type,events.findIndex(e=>e[0]===type&&e[1]===detail)])};
        }),members:g.members.map(m=>m.name),
        recent:g.messages.slice(-16).map(({from,to,text,at})=>({from,to,at,text:text.slice(0,550)}))};
      const result=await this.review(id,evidence);
      if(this.reviews.get(g.id)!==token)return;
      g.checks++;
      if(result.usage){
        const totals=g.reviewUsage??={model:result.model,count:0,input:0,cached:0,output:0};
        totals.count++;
        totals.input+=result.usage.input_tokens||0;
        totals.cached+=result.usage.cached_input_tokens||0;
        totals.output+=result.usage.output_tokens||0;
      }
      if(stopJob){
        if (result.decision!=='interrupt') {stopJob.escalated=false;stopJob.afterStop=0;stopJob.stopping=this.now()}
        if(result.decision==='interrupt'&&this.running.get(id)===stopJob&&stopJob.stopping&&g.paused){
          stopJob.hard?.();
          this.append(g,'system','⏹ '+result.reason);
        }
      }else if(!g.paused){
        if(result.decision!=='continue')this.pause(g,result.reason);
        else {g.automatic=0;g.check=false}
      }
    }catch{
      if(!g.paused)this.pause(g,'Review unavailable');
    }finally{this.reviews.delete(g.id);this.save(g)}
  }
  tick(g){
    if(g.archived||this.reviews.has(g.id))return;
    if(g.paused){
      for(const id of g.active){
        const job=this.running.get(id);
        if(job?.stopping&&!job.escalated&&this.now()-job.stopping>=120000&&job.afterStop>=3){
          job.escalated=true;return this.inspect(g,job);
        }
      }
      return;
    }
    if(g.check&&(g.pending.length||g.active.length))return this.inspect(g);
    const tasks=[];
    for(const item of [...g.pending]){
      if(item.blocked||g.paused||g.check||item.due>this.now()||this.running.has(item.id)||g.pending.find(p=>p.id===item.id)!==item)continue;
      tasks.push(this.start(g,item));
    }
    return Promise.all(tasks);
  }
  async start(g,item){
    const {id}=item;
    // Drain ready messages together, without folding retries or unfinished typing into a batch.
    for(const next of g.pending.filter(p=>p.id===id).slice(1)){
      if(item.token||next.token||next.blocked||next.checkpoint||next.due>this.now()||item.numbers.length+next.numbers.length>32)break;
      item.numbers.push(...next.numbers);
      g.pending.splice(g.pending.indexOf(next),1);
    }
    item.token??=randomUUID();
    const job={...item,started:this.now(),group:g,read:new Set(),activity:[],steps:0};
    job.onActivity=event=>this.activity(g,job,event);
    this.running.set(id,job);
    g.pending.splice(g.pending.indexOf(item),1);
    g.active.push(id);
    g.inflight??={};g.inflight[id]=item;
    try{
      this.save(g);
      const member=g.members.find(m=>m.id===id);
      const result=await this.run(g,member,job,this.context(g,job),(tool,args)=>this.tool(g,job,tool,args));
      if(result.busy){item.due=this.now()+2500;g.pending.unshift(item)}
      else if(result.error)throw Error(result.error);
      else {
        if(!job.stopping)member.lastIncoming=item.numbers.at(-1);
        const answer=result.text?.trim();
        if(answer&&answer!=='[NO_REPLY]'&&answer!==job.last)this.append(g,id,answer);
      }
      if(job.stopping&&!result.busy&&!job.finishedNormally&&!(job.delegated&&job.finished)){
        g.pending.unshift({...item,checkpoint:true});
      }
    }catch(e){
      g.pending.unshift({...item,checkpoint:true,blocked:true});
      const member=g.members.find(m=>m.id===id);
      this.append(g,'system','⚠ '+(member?.name||id)+' · '+String(e.message).slice(0,250));
    }finally{
      delete g.inflight[id];
      g.active=g.active.filter(x=>x!==id);
      this.running.delete(id);
      this.save(g);
    }
  }
}
