// Group views share the drawer menu, modal animations, Markdown and upload API.
window.BigaGroups=(()=>{
  const t=BigaI18n.t,root='/api/providers/biga/groups',createWorkspace=$('newWorkspace').onclick;
  const people='M15 21v-2a6 6 0 0 0-12 0v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M16 4a4 4 0 0 1 0 7.5M17 14q5 1 5 7';
  const folder='M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z';
  const icon=path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  let list=[],room=null,targets=[],reply,expire=0,busy=false,typing=0,submission;
  const post=(path,data={})=>api(root+path,{method:'POST',body:JSON.stringify(data)});
  const protect=fn=>async(...a)=>{try{await fn(...a)}catch(e){toast(t(e.message))}};
  document.body.insertAdjacentHTML('beforeend',`
  <style>
  #groupRoom{position:fixed;inset:0;top:var(--ios-keyboard-viewport-top,0px);height:var(--app-height);z-index:38;background:var(--bg);display:flex;flex-direction:column}
  #groupRecipients,#groupEditor footer{display:flex;align-items:center;gap:8px;padding:8px 12px}
  #groupRoom header{border-bottom:1px solid var(--border-subtle)}
  #groupRoom header strong,#groupEditor footer strong{flex:1;min-width:0}
  #groupRoom :is(header,#groupLog,#groupRecipients,#groupStatus,#groupSuggestions) button{background:transparent;border:0;padding:8px;display:flex;align-items:center}
  #groupStatus{color:var(--muted);font-size:12px;padding:5px 16px;overflow-wrap:anywhere}
  #groupLog{overflow:auto;flex:1;min-height:0;overscroll-behavior:contain;padding:8px max(14px,calc((100% - 840px)/2))}
  #groupLog article{margin-bottom:18px;overflow-wrap:anywhere}
  #groupLog article>button{color:var(--muted);font-size:12px;padding:4px 0;max-width:100%;text-align:left}
  #groupLog article.mine{display:flex;flex-direction:column;align-items:flex-end}
  #groupLog .mine .groupBody{white-space:pre-wrap;background:var(--panel);padding:10px 14px;border-radius:16px;max-width:90%}
  #groupLog .notice{color:var(--muted);text-align:center;font-size:13px}
  #groupLog .groupBody img{max-width:96px;max-height:96px;object-fit:contain}
  #groupLog .groupBody pre{overflow:auto}
  #groupComposer{flex-shrink:0;padding-top:12px}
  #groupSend{display:grid;place-items:center}
  #groupStatus.working{color:var(--text);background:var(--selection-bg);font-weight:500}
  #groupStatus.working::before{content:'';display:inline-block;width:10px;height:10px;border:2px solid var(--muted);border-top-color:transparent;border-radius:50%;margin-right:7px;vertical-align:middle;animation:groupSpin 1s linear infinite}
  @keyframes groupSpin{to{transform:rotate(360deg)}}
  #groupLog .groupMention{color:var(--morandi-blue);font-weight:600}
  #groupRecipients:empty,#groupStatus:empty{display:none}
  #recentChats .recent-title svg{width:15px;height:15px;vertical-align:-2px}
  #groupText{font-size:16px;max-height:30dvh}
  #groupSuggestions{max-height:30dvh;overflow:auto;background:var(--panel);border-top:1px solid var(--border-subtle)}
  #groupSuggestions button{display:block;width:100%;padding:10px 16px;text-align:left;overflow-wrap:anywhere}
  #groupSuggestions button.active{background:var(--bg);color:var(--morandi-blue)}
  #groupRecipients{flex-wrap:wrap;padding:0 12px;gap:4px}
  #groupRecipients button{font-size:13px;background:var(--panel);color:var(--morandi-blue);border-radius:12px;max-width:100%;overflow-wrap:anywhere}
  #groupEditor{z-index:1600}#groupEditor .usageModal{display:flex;flex-direction:column;max-height:78dvh;gap:12px}
  #groupFields{overflow:auto;min-height:0;overflow-wrap:anywhere}
  #groupFields label{display:flex;align-items:center;gap:10px;padding:12px 4px;border-bottom:1px solid var(--border-subtle)}
  #groupFields input[type=checkbox]{width:18px;height:18px;flex-shrink:0}
  #groupFields textarea,#groupFields input:not([type=checkbox]){width:100%;font-size:16px}
  #groupFields small{display:block;color:var(--muted)}
  #groupFields .memberRow,#groupLog .groupByline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #groupFields .memberRow label{flex:1;min-width:0}
  #groupFields .memberSettings,#groupLog .groupByline button{border:0;background:transparent;padding:6px 0;color:var(--morandi-blue);font-size:13px;overflow-wrap:anywhere}
  #groupLog .groupByline .groupReply{color:var(--muted);font-size:12px}
  #groupMemberPrefs{z-index:1610}
  #groupMemberPrefs form{display:grid;gap:14px;max-height:82dvh;overflow:auto}
  #groupMemberPrefs label{display:grid;gap:5px;font-size:13px}
  #groupMemberPrefs select{min-width:0;width:100%;font-size:16px;background:var(--bg);border:1px solid var(--border-subtle);border-radius:10px;padding:10px}
  #groupMemberPrefs small{color:var(--muted);overflow-wrap:anywhere}
  #groupMemberPrefs footer{display:flex;gap:8px;justify-content:flex-end}
  #groupMemberPrefs .fullAccess{color:var(--stop-color)}
  #groupEditor footer{justify-content:flex-end;padding:0}
  #groupRoom.hidden,#groupEditor.hidden,#groupRoom [hidden]{display:none!important}
  </style>
  <section id="groupRoom" class="hidden">
    <header class="mainhead"><button id="groupBack" aria-label="${t('打开工作区')}">${$('menuBtn').innerHTML}</button><strong class="truncate" id="groupHeading"></strong><button id="groupPause"></button><button id="groupMembers" aria-label="${t('管理群成员')}">${icon(people)}</button></header>
    <div id="groupStatus" role="status"></div><div id="groupLog"></div><div id="groupSuggestions" hidden></div><div id="groupRecipients"></div>
    <form id="groupComposer" class="composer"><div class="inputShell">
      <input id="groupFiles" type="file" multiple hidden>
      <textarea rows="1" id="groupText" enterkeyhint="enter" aria-label="${t('输入群消息')}"></textarea>
      <div class="composerStatus">
        <button type="button" class="iconEntry" id="groupAttach" aria-label="${t('上传文件')}">${$('attachmentBtn').innerHTML}</button>
        <button type="button" class="iconEntry" id="groupAt" aria-label="${t('提醒成员')}">@</button>
        <button class="send primary" id="groupSend" aria-label="${t('发送')}">${$('sendBtn').innerHTML}</button>
      </div>
    </div></form>
  </section>
  <div id="groupEditor" class="usageModalBackdrop hidden"><form class="usageModal" role="dialog" aria-modal="true"><strong id="groupEditTitle"></strong><div id="groupFields"></div><footer><button type="button" id="groupCancel">${t('取消')}</button><button class="primary" id="groupSave">${t('确定')}</button></footer></form></div>`);
  document.body.insertAdjacentHTML('beforeend',`
  <div id="groupMemberPrefs" class="usageModalBackdrop hidden">
    <form class="usageModal" role="dialog" aria-modal="true" aria-labelledby="groupPrefsTitle">
      <strong id="groupPrefsTitle"></strong>
      <small id="groupPrefsNotice" role="status"></small>
      <label>${t('模型')}<select id="groupModel"></select></label>
      <label>${t('思考深度')}<select id="groupEffort"></select></label>
      <label>${t('权限')}<select id="groupPermission"></select></label>
      <footer><button type="button" id="prefsCancel">${t('取消')}</button><button class="primary" id="prefsSave">${t('保存')}</button></footer>
    </form>
  </div>`);
  const prefs=$('groupMemberPrefs'),model=$('groupModel'),effort=$('groupEffort'),permission=$('groupPermission');
  let prefsRequest=0;
  $('prefsCancel').onclick=()=>{prefsRequest++;setOverlay(prefs,false)};
  prefs.onclick=e=>{if(e.target===prefs)$('prefsCancel').click()};
  function privatePermission(id){
    const saved=localStorage.getItem('permissionMode-'+id)||localStorage.getItem('permissionMode-last-codex')||codexPermissionProfiles?.defaultId||':workspace';
    return ({default:':workspace',acceptEdits:':workspace',bypassPermissions:':danger-full-access'})[saved]||saved;
  }
  async function syncPermissions(g,only){
    const changes=g.members.filter(m=>m.followPrivate&&(!only||m.id===only)&&privatePermission(m.id)!==m.permission);
    if(!changes.length)return;
    for(const {id} of changes){
      const updated=await post('/'+g.id+'/member-settings',{id,permission:privatePermission(id),syncPrivate:true});
      g.members=updated.members;
    }
  }
  async function configure(g,id){
    const m=g.members.find(x=>x.id===id);
    if(!m)return;
    const request=++prefsRequest,notice=$('groupPrefsNotice'),save=$('prefsSave');
    $('groupPrefsTitle').textContent=m.name;
    notice.textContent=t('读取中…');save.disabled=true;
    for(const el of [model,effort,permission]){el.replaceChildren();el.disabled=true}
    setOverlay(prefs,true);
    const query='?sessionId='+encodeURIComponent(id);
    try{
      const [models,profiles]=await Promise.all(['models','permissions'].map(async type=>
        unwrap(await readSetupApi('/api/providers/codex/'+type+query))));
      if(request!==prefsRequest)return;
      const options=models.models.OPTIONS;
      model.add(new Option(t('跟随私聊模型和推理强度'),''));
      for(const o of options)model.add(new Option(modelLabel(o.label||o.value),o.value));
      model.value=m.model||'';model.disabled=false;
      const updateEffort=()=>{
        const choice=options.find(o=>o.value===model.value);
        effort.replaceChildren(new Option(choice?t('模型默认'):t('跟随私聊'),''));
        for(const {value} of choice?.effort?.values||[])effort.add(new Option(effortLabel(value),value));
        effort.disabled=effort.length===1;
        if(choice?.value===m.model&&choice?.effort?.values?.some(v=>v.value===m.effort))effort.value=m.effort;
      };
      model.onchange=updateEffort;updateEffort();
      const labels={':read-only':t('只读'),':workspace':t('工作区'),':danger-full-access':t('完整访问')};
      const inheritedMode=privatePermission(id);
      permission.add(new Option(t('跟随私聊')+' · '+(labels[inheritedMode]||inheritedMode),'follow'));
      for(const p of profiles.data){
        const o=new Option(labels[p.id]||p.id,p.id);o.disabled=!p.allowed;
        if(p.id===':danger-full-access')o.className='fullAccess';
        permission.add(o);
      }
      const saved=({default:':workspace',acceptEdits:':workspace',bypassPermissions:':danger-full-access'})[m.permission]||m.permission;
      permission.value=m.followPrivate?'follow':profiles.data.some(p=>p.id===saved&&p.allowed)?saved:'';
      permission.disabled=false;
      permission.onchange=()=>permission.classList.toggle('fullAccess',(permission.value==='follow'?inheritedMode:permission.value)===':danger-full-access');
      permission.onchange();
      notice.textContent=t('从下一次任务起，仅在本群生效。');
      save.disabled=false;
      prefs.querySelector('form').onsubmit=async e=>{
        e.preventDefault();
        if(save.disabled||request!==prefsRequest)return;
        if(model.selectedIndex<0||!permission.value){notice.textContent=t('请重新选择可用模型和权限');return}
        save.disabled=true;
        try{
          const updated=await post('/'+g.id+'/member-settings',{id,model:model.value,effort:effort.value,permission:permission.value==='follow'?inheritedMode:permission.value,followPrivate:permission.value==='follow'});
          g.members=updated.members;
          if(request===prefsRequest)$('prefsCancel').click();
          await refresh();
        }catch(error){if(request===prefsRequest){notice.textContent=error.message;save.disabled=false}}
      };
    }catch(error){if(request===prefsRequest)notice.textContent=error.message}
  }
  const editor=$('groupEditor'),fields=$('groupFields'),input=$('groupText'),log=$('groupLog');
  function edit(title,html,submit){
    $('groupEditTitle').textContent=t(title);fields.innerHTML=html;
    setOverlay(editor,true);
    editor.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      protect(async()=>{
        $('groupSave').disabled=true;
        try{await submit();setOverlay(editor,false);await refresh();if(room)await poll()}
        finally{$('groupSave').disabled=false}
      })();
    };
    fields.querySelector('input:not([type=checkbox]),textarea')?.focus();
  }
  $('groupCancel').onclick=()=>setOverlay(editor,false);
  editor.onclick=e=>{if(e.target===editor)$('groupCancel').click()};
  function choose(g){
    const choices=new Map(g.members.map(m=>[m.id,m]));
    for(const s of allRecent){
      const id=sessionId(s);
      if(id&&!s.__draft&&sessionProvider(s)==='codex'&&!choices.has(id))choices.set(id,{id,name:shortSessionTitle(recentTitle(s)).slice(0,120),project:s.__projectName,permission:privatePermission(id)});
    }
    const selected=g.members.map(m=>m.id);
    const rows=[...choices.values()].map(m=>'<label><input type="checkbox" value="'+esc(m.id)+'" '+(selected.includes(m.id)?'checked':'')+'><span>'+esc(m.name)+'<small>'+esc(m.project||m.id.slice(0,10))+'</small></span></label>').join('');
    edit('管理群成员',('<small>'+t('成员共享群记录，按加入时的权限执行。')+'</small>')+(rows||t('暂无成员')),async()=>{
      const ids=[...fields.querySelectorAll('input:checked')].map(el=>el.value);
      await post('/'+g.id+'/members',{members:ids.map(id=>choices.get(id))});
    });
    for(const label of fields.querySelectorAll('label')){
      const id=label.querySelector('input').value;
      if(!g.members.some(m=>m.id===id))continue;
      const row=document.createElement('div'),button=document.createElement('button');
      row.className='memberRow';label.before(row);row.append(label,button);
      button.type='button';button.className='memberSettings';button.textContent=t('成员设置');
      button.onclick=()=>configure(g,id);
      label.querySelector('span').onclick=e=>{e.preventDefault();configure(g,id)};
    }

  }
  function popup(trigger,items){
    const menu=$('workspaceActionButtons');menu.replaceChildren();
    for(const [label,fn,path] of items){
      const b=document.createElement('button');b.textContent=t(label);
      if(path)b.dataset.icon=path;
      if(label==='删除群聊')b.className='deletePermanent';
      b.onclick=protect(async()=>{closeWorkspaceActions();await fn()});menu.append(b);
    }
    openSidebarMenu($('workspaceActionBox'),trigger);
  }
  const nameField=value=>'<input required maxlength="80" value="'+esc(value)+'">';
  $('newWorkspace').onclick=e=>{
    const items=[['新建工作树',createWorkspace,folder],['新建群聊',()=>edit('新建群聊',nameField(''),async()=>{
      const g=await post('',{name:fields.firstChild.value});await open(g);
    }),people]];
    if(list.some(g=>g.archived))items.push(['已归档群聊',()=>popup(e.target.closest('button'),list.filter(g=>g.archived).map(g=>[g.name,async()=>{await post('/'+g.id+'/resume');await refresh();await open(g)},people]))]);
    popup(e.currentTarget,items);
  };
  async function change(g,action,data){
    await post('/'+g.id+'/'+action,data);if(room?.id===g.id&&['archive','delete'].includes(action))leave();await refresh();if(room)await poll();
  }
  function actions(g,trigger){
    popup(trigger,[
      ['管理群成员',()=>choose(g),people],
      ['重命名群聊',()=>edit('重命名群聊',nameField(g.name),()=>change(g,'rename',{name:fields.firstChild.value}))],
      ['群聊规则',()=>edit('群聊规则','<textarea rows="6" maxlength="4000">'+esc(g.rules)+'</textarea>',()=>change(g,'rules',{rules:fields.firstChild.value}))],
      ['导出聊天记录',async()=>{
        const {messages}=await api(root+'/'+g.id);
        const blob=new Blob([messages.map(m=>new Date(m.at).toLocaleString()+' '+sender(m)+'\n'+m.text).join('\n\n')],{type:'text/plain;charset=utf-8'});
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=g.name+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      },'M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5'],
      [g.paused?'继续协作':'暂停协作',()=>change(g,g.paused?'resume':'pause'),g.paused?'M6 4v16l14-8z':'M8 5v14m8-14v14'],
      ['归档群聊',()=>change(g,'archive')],
      ['删除群聊',()=>edit('删除群聊',t('仅删除群聊和群记录，保留成员原对话。'),()=>change(g,'delete'))]
    ]);
  }
  function render(tree){
    for(const g of list.filter(g=>!g.archived).sort((a,b)=>b.updated-a.updated)){
      const row=document.createElement('div');row.className='row-item';
      row.innerHTML='<button class="item-left"><span class="icon-folder-wrapper">'+icon(people)+'</span><span class="truncate">'+esc(g.name)+'</span></button><button class="icon-more-btn" aria-label="'+t('群聊选项')+'">'+sidebarMoreIcon+'</button>';
      row.firstChild.onclick=protect(()=>open(g));row.lastChild.onclick=()=>actions(g,row.lastChild);
      tree.insertBefore(row,[...tree.children].find(el=>el.dataset.projectId&&Number(el.dataset.updated||0)<g.updated)||null);
    }
  }
  async function refresh(){
    try{const groups=await api(root);if(JSON.stringify(groups)!==JSON.stringify(list)){list=groups;renderProjectTree();renderRecentChats()}}
    catch(e){console.warn('Groups:',e.message)}
  }
  function leave(){
    if(!room)return;
    room=null;submission=undefined;$('groupRoom').classList.add('hidden');
  }
  function recent(){
    return list.filter(g=>!g.archived).map(g=>({group:g,updatedAt:g.updated}));
  }
  function recentRow(g){
    const row=document.createElement('div');
    row.className='recent-item'+(room?.id===g.id?' active':'');
    row.innerHTML='<button class="recent-main"><span class="truncate recent-title">'+icon(people)+' '+esc(g.name)+'</span><span class="recent-sub">'+esc(formatRecentTime({updatedAt:g.updated}))+'</span></button><button class="icon-more-btn" aria-label="'+t('群聊选项')+'">'+sidebarMoreIcon+'</button>';
    row.firstChild.onclick=protect(()=>open(g));row.lastChild.onclick=()=>actions(g,row.lastChild);
    return row;
  }
  function sender(m){return m.from==='user'?t('我'):m.name||t('系统')}
  const member=id=>room.members.find(m=>m.id===id)?.name||id.slice(0,8);
  let mentions=[],previousText='';
  function trackMentions(){
    const text=input.value;
    if(text===previousText)return;
    let start=0;
    while(start<text.length&&text[start]===previousText[start])start++;
    let end=previousText.length,delta=text.length-end;
    while(end>start&&end+delta>start&&text[end+delta-1]===previousText[end-1])end--;
    if(mentions.length){
      mentions=mentions.filter(m=>{
        if(m.end<=start)return true;
        if(m.start<end)return false;
        m.start+=delta;m.end+=delta;return true;
      });
      targets=[...new Set(mentions.flatMap(m=>m.ids))];
    }
    previousText=text;
  }
  function chips(){
    const bar=$('groupRecipients');bar.replaceChildren();
    function chip(text,fn){
      const b=document.createElement('button');b.textContent=text+' ×';b.onclick=()=>{fn();chips()};bar.append(b);
    }
    if(reply)chip('↩ #'+reply,()=>reply=undefined);
    if(!mentions.length)for(const id of targets)chip('@'+member(id),()=>targets=targets.filter(x=>x!==id));
    if($('groupFiles').files.length)chip([...$('groupFiles').files].map(f=>f.name).join(', '),()=>$('groupFiles').value='');
    input.placeholder=t(targets.length?'输入群消息':'仅发到群里，@ 成员可唤醒');
  }
  function append(m){
    const a=document.createElement('article');
    if(m.from==='system'){a.className='notice';a.textContent=t(m.text);log.append(a);return}
    if(m.from==='user')a.className='mine';
    const label=document.createElement('button');
    const byline=document.createElement('div');byline.className='groupByline';
    const editable=room.members.some(member=>member.id===m.from);
    if(editable){
      const name=document.createElement('button');name.textContent=sender(m);
      name.onclick=()=>configure(room,m.from);byline.append(name);
    }
    label.className='groupReply';
    label.textContent=(editable?'':sender(m)+' · ')+new Date(m.at).toLocaleTimeString()+'  ↩ '+(m.reply?'#'+m.reply:'');
    label.onclick=()=>{reply=m.n;if(!mentions.length)targets=room.members.filter(x=>m.from==='user'?m.to.includes(x.id):m.from===x.id).map(x=>x.id);expire=Date.now()+180000;chips();input.focus()};
    const body=document.createElement('div');body.className='groupBody';
    if(m.from==='user'){
      let offset=0;
      for(const tag of m.mentions||[]){
        body.append(m.text.slice(offset,tag.start));
        const span=document.createElement('span');span.className='groupMention';
        span.textContent=m.text.slice(tag.start,tag.end);body.append(span);
        offset=tag.end;
      }
      body.append(m.text.slice(offset));
    }else body.innerHTML=md(m.text);
    if(!m.mentions?.length&&m.to.length){
      const names=m.to.map(id=>'@'+member(id)).filter(name=>!m.text.includes(name));
      if(names.length){
        const prefix=document.createElement('span');prefix.className='groupMention';
        prefix.textContent=names.join(' ')+' ';body.prepend(prefix);
      }
    }
    for(const file of m.attachments||[]){
      const b=document.createElement('button');b.textContent=file.name||filenameOf(file.path);
      b.onclick=()=>previewLocalFile(file.path,b.textContent);body.append(b);
    }
    byline.append(label);a.append(byline,body);log.append(a);
  }
  async function poll(){
    const r=room;if(!r||r.loading)return;r.loading=true;
    try{
      const data=await api(root+'/'+r.id+'?after='+r.count);
      if(r!==room)return;
      Object.assign(r,data);
      const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<70;
      for(const msg of data.messages){append(msg);r.count=msg.n}
      if(bottom&&data.messages.length)log.scrollTop=log.scrollHeight;
      $('groupHeading').textContent=r.name+' ('+r.members.length+')';
      $('groupPause').textContent=t(r.paused?'继续协作':'暂停协作');
      $('groupPause').disabled=r.paused&&(r.active.length>0||r.reviewing);
      $('groupSend').disabled=r.paused||busy;
      const activity=id=>{
        const progress=r.progress?.find(p=>p.id===id);
        const elapsed=Math.max(0,Math.floor((Date.now()-progress?.started)/1000))||0;
        const clock=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
        return member(id)+' · '+t('执行中')+' '+clock+(progress?.steps?' · '+t('工具调用')+' '+progress.steps:'');
      };
      $('groupStatus').classList.toggle('working',!!r.active.length&&!r.paused);
      const state=[r.paused?t(r.active.length?'正在安全收尾':'已暂停'):r.reviewing?t('正在检查协作进度'):'',
        ...r.active.filter(id=>!r.approvals.includes(id)).map(activity),...new Set(r.waiting.map(id=>member(id)+' · '+t('排队中')))];
      $('groupStatus').textContent=state.filter(Boolean).join(' / ')||(r.members.length?'':t('暂无成员'));
      for(const id of r.blocked){
        const button=document.createElement('button');
        button.textContent=member(id)+' · '+t('检查进度后重试');
        button.disabled=r.paused;
        button.onclick=protect(()=>change(r,'retry',{id}));
        $('groupStatus').append(button);
      }
      for(const id of r.approvals){
        const button=document.createElement('button');
        button.textContent=member(id)+' · '+t('前往原对话确认权限');
        button.onclick=protect(async()=>{
          if(busy)return;
          const session=allRecent.find(s=>sessionId(s)===id)||unwrap(await api('/api/providers/sessions/'+encodeURIComponent(id)));
          room=null;$('groupRoom').classList.add('hidden');await openRecentSession(session);
        });
        $('groupStatus').append(button);
      }
      const oldTargets=targets.join(',');
      targets=targets.filter(id=>r.members.some(m=>m.id===id));
      if(Date.now()>expire&&!input.value)targets=[];
      if(!busy&&oldTargets!==targets.join(','))chips();
    }finally{r.loading=false}
  }
  async function open(g){
    if(busy)return;closeDrawer();if(room?.id===g.id)return;
    mentions=[];previousText='';menu.hidden=true;room={...g,count:0};targets=[];reply=undefined;input.value='';$('groupFiles').value='';log.replaceChildren();
    $('groupRoom').classList.remove('hidden');chips();await poll();
  }
  $('groupBack').onclick=()=>{if(!busy){renderRecentChats();openDrawer()}};
  $('groupMembers').onclick=()=>choose(room);
  $('groupPause').onclick=protect(()=>change(room,room.paused?'resume':'pause'));
  const menu=$('groupSuggestions');
  let index=0;
  function suggest(){
    menu.replaceChildren();menu.hidden=true;index=0;
    const end=input.selectionStart;
    const match=input.value.slice(0,end).match(/(?:^|[^a-zA-Z0-9_])([@＠]([^\s@＠]*))$/);
    if(!match||end!==input.selectionEnd||!room?.members.length)return;
    const query=match[2].toLowerCase();
    const choices=room.members.filter(m=>m.name.toLowerCase().includes(query));
    if(t('所有人').toLowerCase().includes(query))choices.push({name:t('所有人')});
    for(const m of choices){
      const b=document.createElement('button');
      b.type='button';b.textContent='@'+m.name;
      if(!m.id)b.id='groupAll';
      b.onmousedown=e=>e.preventDefault();
      b.onclick=()=>{
        const start=end-match[1].length,token='@'+m.name;
        input.setRangeText(token+' ',start,end,'end');
        trackMentions();
        mentions.push({start,end:start+token.length,ids:m.id?[m.id]:room.members.map(x=>x.id)});
        mentions.sort((a,b)=>a.start-b.start);
        targets=[...new Set(mentions.flatMap(m=>m.ids))];
        expire=Date.now()+180000;
        menu.hidden=true;chips();input.focus();input.oninput();
      };
      menu.append(b);
    }
    if(menu.firstChild){menu.hidden=false;menu.firstChild.className='active'}
  }
  document.addEventListener('pointerdown',e=>{
    if(!menu.contains(e.target)&&e.target!==input)menu.hidden=true;
  });
  $('groupAt').onclick=()=>{
    if(busy)return;
    input.focus();
    const prefix=/[a-zA-Z0-9_]$/.test(input.value.slice(0,input.selectionStart))?' @':'@';
    input.setRangeText(prefix,input.selectionStart,input.selectionEnd,'end');input.oninput();
  };
  input.onclick=suggest;
  $('groupAttach').onclick=()=>$('groupFiles').click();
  $('groupFiles').onchange=chips;
  input.oninput=()=>{
    trackMentions();chips();input.style.height='auto';input.style.height=input.scrollHeight+'px';
    suggest();
    if(targets.length&&Date.now()-typing>1200){typing=Date.now();post('/'+room.id+'/typing',{to:targets}).catch(()=>{})}
  };
  input.onblur=()=>requestAnimationFrame(updateAppHeight);
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(!menu.hidden){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();menu.hidden=true;return}
      if(e.key==='Enter'){e.preventDefault();menu.children[index].click();return}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();menu.children[index].className='';
        index=(index+(e.key==='ArrowDown'?1:-1)+menu.children.length)%menu.children.length;
        menu.children[index].className='active';menu.children[index].scrollIntoView({block:'nearest'});return;
      }
    }
    if(e.key==='Backspace'&&input.selectionStart===input.selectionEnd){
      const pos=input.selectionStart;
      const tag=mentions.find(m=>m.end===pos||(m.end+1===pos&&input.value[m.end]===' '));
      if(tag){e.preventDefault();input.setRangeText('',tag.start,pos,'end');input.oninput();return}
    }
    if(!mentions.length&&e.key==='Backspace'&&!input.selectionStart&&!input.selectionEnd&&targets.length){
      e.preventDefault();targets.pop();chips();return;
    }
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();$('groupComposer').requestSubmit()}};
  $('groupComposer').onsubmit=e=>{
    e.preventDefault();if(busy||room.paused)return;
    const files=[...$('groupFiles').files],text=input.value.trim()||files.map(f=>f.name).join(', ');
    if(!text)return;
    const leading=input.value.length-input.value.trimStart().length;
    const tags=mentions.map(({start,end})=>({start:start-leading,end:end-leading}));
    const to=targets.filter(id=>room.members.some(m=>m.id===id)),quoted=reply;
    const signature=JSON.stringify([room.id,text,to,quoted]);
    if(!submission||submission.signature!==signature||submission.files.length!==files.length||files.some((f,i)=>submission.files[i]!==f)){
      submission={signature,files,key:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')};
    }
    const {key}=submission;
    busy=true;input.readOnly=true;$('groupSend').disabled=true;
    protect(async()=>{
      try{
        let attachments=submission.attachments||[];
        if(files.length&&!submission.attachments){
          const form=new FormData();for(const file of files)form.append('files',file);
          attachments=unwrap(await api('/api/assets/files',{method:'POST',body:form})).attachments;
          if(attachments?.length!==files.length)throw Error(t('附件上传未完成'));
          submission.attachments=attachments;
        }
        await syncPermissions(room);
        await post('/'+room.id+'/post',{text,key,to,reply:quoted,attachments,mentions:tags});
        mentions=[];previousText='';menu.hidden=true;submission=undefined;expire=Date.now()+180000;reply=undefined;input.value='';input.style.height='auto';$('groupFiles').value='';chips();
        await poll();log.scrollTop=log.scrollHeight;
      }finally{busy=false;input.readOnly=false;$('groupSend').disabled=room.paused}
    })();
  };
  setInterval(()=>{if(room&&!document.hidden)poll().catch(e=>$('groupStatus').textContent=e.message)},2000);
  return {render,refresh,recent,recentRow,leave,get active(){return !!room},
    permissionChanged:protect(async id=>{for(const g of list)await syncPermissions(g,id)})};
})();
