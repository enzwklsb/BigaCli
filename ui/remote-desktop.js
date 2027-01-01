// User-operated screen sharing, separate from the Agent's desktop tools.
import desktopKeysyms from '/api/remote-desktop/novnc/core/input/keysymdef.js';
const t=(key)=>window.BigaI18n.t(key);
// Device type, not viewport width: include desktop-mode iPads, exclude touch PCs.
const desktopUserAgent=navigator.userAgent;
const desktopPlatform=navigator.userAgentData?.platform||navigator.platform||'';
const desktopAvailable=!/Windows|Win32|Win64/i.test(desktopUserAgent+' '+desktopPlatform)&&(/Android|iPhone|iPad|iPod/i.test(desktopUserAgent)||(/Mac/i.test(desktopPlatform)&&navigator.maxTouchPoints>1));
document.getElementById('remoteDesktopButton').hidden=!desktopAvailable;
const style=document.createElement('style');
style.textContent=`#remoteDesktopNotice{position:fixed;bottom:150px;left:50%;transform:translateX(-50%);z-index:89;max-width:90vw;padding:10px 16px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--panel);color:var(--text)}
#remoteDesktopPanel{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:16px;height:var(--drawer-height,var(--app-height));background:var(--popup-shade);touch-action:none;overscroll-behavior:contain}#remoteDesktopPanel[hidden],#remoteDesktopNotice[hidden]{display:none}
#remoteDesktopStatus{padding:8px 20px;font-size:12px;color:var(--muted);margin:0;overflow-wrap:anywhere}#remoteDesktopSetup{padding:16px;font-size:14px;line-height:1.6}#remoteDesktopScreen{flex:1;min-height:0;overflow:auto;background:transparent}#remoteDesktopButton{display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--text);padding:8px}`;
document.head.append(style);
style.textContent+='#remoteDesktopButton[hidden]{display:none}';
style.textContent+='#remoteDesktopScreen{min-width:0;overflow:hidden}#remoteDesktopScreen,#remoteDesktopScreen *{touch-action:none;overscroll-behavior:contain}';
style.textContent+='#remoteDesktopKeyboard{box-sizing:border-box;width:calc(100% - 24px);margin:0 12px 8px;font-size:16px;color:var(--text);background:var(--bg);border:1px solid var(--border-subtle);border-radius:8px;padding:6px;resize:none}#remoteDesktopKeyboardButton{margin-inline-start:auto;padding:8px;background:transparent;border:0}#remoteDesktopKeyboardButton svg{display:block}';
const panel=document.createElement('div');panel.id='remoteDesktopPanel';panel.className='usageModalBackdrop';panel.hidden=true;
panel.innerHTML='<section class="usageModal" role="dialog" aria-modal="true" aria-labelledby="remoteDesktopTitle"><div class="conversationFilesHead"><span id="remoteDesktopTitle"></span><button id="remoteDesktopKeyboardButton" type="button" hidden><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"/></svg></button></div><textarea id="remoteDesktopKeyboard" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" hidden></textarea><p id="remoteDesktopStatus" role="status"></p><div id="remoteDesktopSetup"><p id="remoteDesktopHelp"></p><button id="remoteDesktopEnable" type="button"></button></div><div id="remoteDesktopScreen"></div></section>';
const notice=document.createElement('button');notice.id='remoteDesktopNotice';notice.hidden=true;notice.type='button';
document.body.append(panel,notice);
const el=id=>document.getElementById(id);let rfb=null,epoch=0,status=null,connecting=false,failed=false;
const keyboardButton=el('remoteDesktopKeyboardButton'), keyboard=el('remoteDesktopKeyboard');
const editingKeys={Backspace:0xff08,Tab:0xff09,Enter:0xff0d,Delete:0xffff,ArrowLeft:0xff51,ArrowUp:0xff52,ArrowRight:0xff53,ArrowDown:0xff54};
function sendKeyboardKey(keysym){if(!keyboardButton.hidden)rfb?.sendKey(keysym);}
function resetKeyboard(){keyboard.value='\u200b';keyboard.setSelectionRange(1,1);}
function flushKeyboard(event){
 if(!keyboard.value&&event?.inputType==='deleteContentBackward')sendKeyboardKey(editingKeys.Backspace);
 for(const char of keyboard.value.replace(/^\u200b/,''))sendKeyboardKey(char==='\n'?editingKeys.Enter:desktopKeysyms.lookup(char.codePointAt(0)));
 resetKeyboard();
}
keyboardButton.onclick=()=>{keyboard.hidden=false;keyboard.focus({preventScroll:true});resetKeyboard();};
keyboard.onblur=()=>{keyboard.hidden=true;keyboard.value='';};
keyboard.oninput=event=>{if(!event.isComposing)flushKeyboard(event);};
keyboard.oncompositionend=()=>setTimeout(()=>{if(!keyboard.hidden)flushKeyboard();},0);
keyboard.onbeforeinput=event=>{
 if(!event.isComposing&&event.cancelable&&event.inputType==='deleteContentBackward'){event.preventDefault();sendKeyboardKey(editingKeys.Backspace);}
};
keyboard.onkeydown=event=>{
 if(event.isComposing||event.keyCode===229||!Object.hasOwn(editingKeys,event.key))return;
 event.preventDefault();sendKeyboardKey(editingKeys[event.key]);
};
function hideKeyboard(){keyboardButton.hidden=true;keyboard.blur();keyboard.hidden=true;keyboard.value='';}
function fitKeyboardViewport(){
 const viewport=window.visualViewport;
 panel.style.top=!keyboard.hidden&&viewport?viewport.offsetTop+'px':'';
 panel.style.height=!keyboard.hidden&&viewport?viewport.height+'px':'';
}
keyboard.addEventListener('focus',fitKeyboardViewport);
keyboard.addEventListener('blur',fitKeyboardViewport);
window.visualViewport?.addEventListener('resize',fitKeyboardViewport);
window.visualViewport?.addEventListener('scroll',fitKeyboardViewport);
function label(id,key){el(id).textContent=t(key);if(id==='remoteDesktopStatus')el(id).hidden=false}
function enableLocalGestures(client){
 // noVNC 1.7.0's display scale also maps pointer coordinates back to the desktop.
 // Keep that mapping intact instead of applying a separate CSS transform.
 const screen=client._screen,canvas=client._canvas,display=client._display;
 const updateScale=client._updateScale.bind(client);
 let scale=null,gesture=null,midpoint=null;
 const fit=()=>Math.min(screen.clientWidth/canvas.width,screen.clientHeight/canvas.height);
 client._updateScale=()=>{
  if(scale===null){updateScale();return}
  scale=Math.max(fit(),Math.min(4,scale));display.scale=scale;
 };
 function zoom(next,x,y,anchor){
  const before=canvas.getBoundingClientRect(),old=display.scale;
  const point=anchor||{x:(x-before.left)/old,y:(y-before.top)/old};
  scale=next;client._updateScale();
  const after=canvas.getBoundingClientRect();
  screen.scrollLeft+=after.left+point.x*display.scale-x;
  screen.scrollTop+=after.top+point.y*display.scale-y;
 }
 canvas.addEventListener('touchmove',event=>{
  if(event.touches.length===2){const [a,b]=event.touches;midpoint={x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}}
 },{capture:true,passive:true});
 function handle(event){
  const d=event.detail;if(d.type!=='pinch'&&d.type!=='twodrag')return;
  event.stopImmediatePropagation();
  if(event.type==='gesturestart'){
   const rect=canvas.getBoundingClientRect();
   gesture={scale:display.scale,distance:Math.max(1,Math.hypot(d.magnitudeX,d.magnitudeY)),x:(d.clientX-rect.left)/display.scale,y:(d.clientY-rect.top)/display.scale,dx:0,dy:0};
  }else if(event.type==='gesturemove'&&gesture){
   if(d.type==='pinch'){
    const center=midpoint||{x:d.clientX,y:d.clientY};
    zoom(gesture.scale*Math.hypot(d.magnitudeX,d.magnitudeY)/gesture.distance,center.x,center.y,gesture);
   }else{
    screen.scrollLeft-=d.magnitudeX-gesture.dx;screen.scrollTop-=d.magnitudeY-gesture.dy;
    gesture.dx=d.magnitudeX;gesture.dy=d.magnitudeY;
   }
  }else if(event.type==='gestureend'){gesture=null;midpoint=null}
 }
 for(const type of ['gesturestart','gesturemove','gestureend'])canvas.addEventListener(type,handle,true);
}
async function request(route,method='GET'){
 const response=await fetch('/api/remote-desktop/'+route,{method,headers:method==='POST'?{'Content-Type':'application/json'}:undefined,body:method==='POST'?'{}':undefined});
 const value=await response.json();if(!response.ok)throw Error(t(value.error||'电脑画面连接失败，请重试。'));return value;
}
function disconnect(){hideKeyboard();epoch++;connecting=false;failed=false;rfb?.disconnect();rfb=null;el('remoteDesktopScreen').replaceChildren()}
const seenKey='biga.desktop.seen';
let seen=[];
try{seen=JSON.parse(localStorage.getItem(seenKey)||'[]')}catch{}
function remember(ids){
 if(JSON.stringify(seen)===JSON.stringify(ids))return;
 seen=ids;
 try{localStorage.setItem(seenKey,JSON.stringify(ids))}catch{}
}
function close(){panel.hidden=true;disconnect();notice.hidden=true;el('remoteDesktopButton').focus()}
async function connect(){
 if(!desktopAvailable)return;
 if(connecting||rfb||failed)return;const current=++epoch;connecting=true;label('remoteDesktopStatus','正在连接电脑画面…');
 try{
  const [{default:RFB},credentials]=await Promise.all([import('/api/remote-desktop/novnc/core/rfb.js'),request('connect','POST')]);
  if(current!==epoch||panel.hidden)return;
  const url=new URL('/remote-desktop',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('token',credentials.ticket);
  rfb=new RFB(el('remoteDesktopScreen'),url.href,{credentials:{password:credentials.password}});
  rfb.scaleViewport=true;rfb.resizeSession=false;rfb.showDotCursor=true;rfb.background='transparent';
  enableLocalGestures(rfb);
  rfb.addEventListener('connect',()=>{if(current===epoch){label('remoteDesktopStatus','已连接，可直接点击电脑画面。');el('remoteDesktopStatus').hidden=true;keyboardButton.hidden=false}});
  rfb.addEventListener('disconnect',()=>{if(current===epoch){hideKeyboard();rfb=null;failed=true;el('remoteDesktopScreen').replaceChildren();label('remoteDesktopStatus','连接已断开，请关闭电脑桌面后重新打开。')}});
  rfb.addEventListener('securityfailure',()=>{if(current===epoch)label('remoteDesktopStatus','电脑画面连接失败，请重试。')});
 }catch(error){if(current===epoch){failed=true;el('remoteDesktopStatus').textContent=error.message}}
 finally{if(current===epoch)connecting=false}
}
function render(){
 el('remoteDesktopStatus').hidden=!!rfb&&rfb._rfbConnectionState==='connected'&&!status?.error&&!status?.operation;
 label('remoteDesktopTitle','电脑桌面');
 keyboardButton.title=t('键盘');
 keyboardButton.setAttribute('aria-label',keyboardButton.title);
 keyboard.setAttribute('aria-label',t('键盘'));
 label('remoteDesktopHelp','首次启用需在电脑端允许一次 Windows 授权。之后可在这里查看和点击授权弹窗。小型桌面服务随 Windows 启动，仅监听本机，不改变 Agent 权限。');
 el('remoteDesktopSetup').hidden=!!status?.installed&&!status?.error;
 const operationLabel=status?.needsAttention?'正在等待电脑端授权。':'正在启用电脑桌面，请稍候。';
 label('remoteDesktopEnable',status?.operation?operationLabel:status?.installed?'重新启用':'启用电脑画面');
 el('remoteDesktopEnable').disabled=!!status?.operation||status?.supported===false;
 if(status?.supported===false)label('remoteDesktopStatus','此功能需要 Windows 10 或以上的 x64 电脑。');
 else if(status?.error)el('remoteDesktopStatus').textContent=t(status.error);
 else if(status?.operation)label('remoteDesktopStatus',operationLabel);
 else if(!status?.installed)label('remoteDesktopStatus','请先启用电脑画面。');
 label('remoteDesktopNotice','电脑有授权窗口待处理，点击查看');
}
async function refresh(){
 if(!desktopAvailable)return;
 try{
  status=await request('status');
  if(document.hidden)return;
  const ids=status.attentionIds||[];
  remember(panel.hidden?ids.filter(id=>seen.includes(id)):ids);
  notice.hidden=!panel.hidden||ids.length===seen.length;
  if(!notice.hidden&&status.installed){open();return}
  if(!panel.hidden){render();if(status.installed&&!status.operation&&!status.error)await connect()}
 }catch(error){if(!panel.hidden)el('remoteDesktopStatus').textContent=error.message}
}
function open(){if(!desktopAvailable)return;panel.hidden=false;notice.hidden=true;remember(status?.attentionIds||[]);render();void refresh()}
window.BigaDesktop={open,available:desktopAvailable};
el('remoteDesktopButton').onclick=open;notice.onclick=open;
panel.addEventListener('click',event=>{if(event.target===panel)close()});
el('remoteDesktopEnable').onclick=async()=>{el('remoteDesktopEnable').disabled=true;try{disconnect();await request('enable','POST');await refresh()}catch(error){el('remoteDesktopStatus').textContent=error.message;el('remoteDesktopEnable').disabled=false}};
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){close();event.stopImmediatePropagation()}},true);
window.addEventListener('pagehide',disconnect);
document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else void refresh()});
if(desktopAvailable){setInterval(()=>{if(!document.hidden)void refresh()},2500);void refresh();}
