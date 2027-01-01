import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

export const groupTurn = Symbol('internal group turn');
const tools = [
  {name:'group_history', annotations:{readOnlyHint:true}, description:'Read this group only. Filter by substring, author ID, or message number. Returns up to 20 entries. Read longer text with number and offset.',
    inputSchema:{type:'object',properties:{number:{type:'integer',minimum:1},offset:{type:'integer',minimum:0},query:{type:'string'},author:{type:'string'},before:{type:'integer'},after:{type:'integer'}},additionalProperties:false}},
  {name:'group_files',annotations:{readOnlyHint:true},description:'List shared file metadata and paths in this group, including posts without mentions. Filter by filename substring or author ID. Up to 20 messages, use before with the oldest message number to page back.',
    inputSchema:{type:'object',properties:{query:{type:'string'},author:{type:'string'},before:{type:'integer',minimum:1}},additionalProperties:false}},
  {name:'group_post',annotations:{destructiveHint:false,idempotentHint:true},description:'Post to this group. Specify member IDs in to for actionable handoffs only. Omit to for progress. Reuse the same key when retrying a post.',
    inputSchema:{type:'object',required:['text','key'],properties:{handled:{type:'array',items:{type:'integer',minimum:1},description:'Only requests read via group_history and fully resolved in this turn. Reading alone does not resolve them.'},key:{type:'string'},text:{type:'string'},to:{type:'array',items:{type:'string'}}},additionalProperties:false}}
];

// Each server is tied to one invocation. No client-selected sender, room or session.
export async function openGroupTools(call) {
  const path='/'+randomUUID();
  const server=createServer(async(req,res)=>{
    if(req.url!==path || req.headers.origin || req.headers.host!=='127.0.0.1:'+server.address()?.port)return res.writeHead(403).end();
    if(req.method!=='POST')return res.writeHead(405).end();
    try {
      let body='';
      req.setEncoding('utf8');
      for await(const chunk of req){body+=chunk;if(body.length>65536)return res.writeHead(413).end()}
      const {method,id,params}=JSON.parse(body);
      if(id===undefined)return res.writeHead(202).end();
      const reply={jsonrpc:'2.0',id};
      if(method==='initialize')reply.result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'bigacli-group',version:'1'}};
      else if(method==='ping')reply.result={};
      else if(method==='tools/list')reply.result={tools};
      else if(method==='tools/call'){
        try{reply.result={content:[{type:'text',text:JSON.stringify(call(params.name,params.arguments||{}))}]}}
        catch(e){reply.result={isError:true,content:[{type:'text',text:e.message}]}}
      }else reply.error={code:-32601,message:'Unknown method'};
      res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(reply));
    }catch{res.writeHead(400).end()}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {config:{url:'http://127.0.0.1:'+server.address().port+path,required:true},
    close(){server.close();server.closeAllConnections()}};
}
