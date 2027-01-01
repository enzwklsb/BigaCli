// Only the private chat and its search use this view. The Codex rollout,
// handoff, fork anchors and model context still include complete group turns.
function groupPrompt(text){
  const prefix='[BigaCli Group] ';
  if(typeof text!=='string'||!text.startsWith(prefix))return false;
  try{
    const data=JSON.parse(text.slice(prefix.length).split(/\n\s*<(?:files|images)_input>/,1)[0]);
    return typeof data.group==='string' && typeof data.self==='string'
      && Array.isArray(data.members)&&data.members.some(m=>m.id===data.self)
      && Array.isArray(data.incoming)&&data.incoming.length>0;
  }catch{return false}
}

export function privateTranscriptFilter(){
  let hidden=false,turnId;
  return ({type,payload:p})=>{
    if(!p)return true;
    const id=p.turn_id||p.internal_chat_message_metadata_passthrough?.turn_id;
    if((id&&turnId&&id!==turnId)||type==='session_meta'||(type==='event_msg'&&
      ['task_started','task_complete','turn_aborted','thread_rolled_back'].includes(p.type)))hidden=false;
    if(id)turnId=id;
    const event=type==='event_msg'&&p.type==='user_message';
    const input=type==='response_item'&&p.type==='message'&&p.role==='user';
    if(event||input){
      const parts=event?[p.message]:Array.isArray(p.content)?p.content.map(part=>part?.text):[p.content];
      if(parts.some(groupPrompt))hidden=true;
      // Some older rollouts omit turn boundaries. Never hide a later private
      // prompt on that account. Injected context and the pause signal stay hidden.
      else if(hidden&&parts.some((part,i)=>typeof part==='string'&&part.trim()
        &&!part.startsWith('[BigaCli] Group paused.')
        &&(event||p.internal_chat_message_metadata_passthrough?.content_item_kinds?.[i]?.startsWith('user.'))))hidden=false;
    }
    return !hidden||p.type==='token_count';
  };
}
