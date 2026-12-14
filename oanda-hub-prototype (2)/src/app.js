// OANDA HUB — Verify, Review, Fund prototype
// app.js — state, views (12 verify / 13 review / 14 fund), camera, upload,
// processing, dialogs, animation hooks. Companion files: index.html, styles.css.

"use strict";
var OHC=window.OH_CONTENT, OHM=window.OHModel; /* content.js + model.js (pure logic, unit-tested) */
/* ================= Device detection — native, automatic ================= */
function detectDevice(){
  var w = window.innerWidth || document.documentElement.clientWidth || 1024;
  var coarse = false, fine = false;
  try{ coarse = window.matchMedia("(pointer: coarse)").matches; fine = window.matchMedia("(pointer: fine)").matches; }catch(e){}
  var touch = (navigator.maxTouchPoints||0) > 0;
  var ua = navigator.userAgent||"";
  var uaMobile = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  var uaTablet = /iPad|Tablet/i.test(ua) || (ua.indexOf("Macintosh")>-1 && touch);
  if(w < 860) return "mobile";
  if(uaMobile && coarse && w < 1024) return "mobile";
  if(uaTablet && w < 900) return "mobile";
  if(coarse && !fine && w < 900) return "mobile";
  return "desktop";
}
function platformLabel(){
  var ua = navigator.userAgent||"";
  if(/iPhone/i.test(ua)) return "iPhone";
  if(/iPad/i.test(ua)) return "iPad";
  if(/Android/i.test(ua)) return "Android";
  if(/Macintosh|Mac OS/i.test(ua)) return "macOS";
  if(/Windows/i.test(ua)) return "Windows";
  if(/Linux/i.test(ua)) return "Linux";
  return "This device";
}

/* ================= State ================= */
var S = {
  mode:"auto", detected:detectDevice(), dev:detectDevice(),
  view:"action", fails:0,
  front:null, back:null, frontErr:"", backErr:"",
  source:null, procStep:0,
  cam:{side:"front",locked:false,flash:false},
  amount:500, custom:"", method:"ach", amountErr:false,
  sheet:false, dialog:null,
  phoneVal:"", phoneErr:false, toastMsg:"",
  stream:null, _focusSheet:false, _focusDlg:false, _returnFocus:null,
  toolbarHidden:false, menuOpen:false, _exiting:false, _lastStep:1, _fundedSeen:false
};
var timers=[], toastTimer=null, pendingSide="front", resizeTimer=null;
var METHODS=OHC.methods;
var CRUMB={action:"12 · Action required",upload:"12 · Upload photos",camera:"12 · Scan ID",processing:"12 · Checking ID",failed:"12 · Scan didn't go through",review:"13 · Under review",verified:"14 · Ready to fund",funded:"Funded"};
var STEP_LABELS=["Application","Verify ID","Review","Fund & trade"];

/* ================= Helpers ================= */
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function closestEl(node,sel){var el=node;while(el&&el.nodeType!==1)el=el.parentNode;if(!el||!el.closest)return null;return el.closest(sel);}
function later(fn,ms){var id=setTimeout(fn,ms);timers.push(id);return id;}
function clearTimers(){for(var i=0;i<timers.length;i++)clearTimeout(timers[i]);timers=[];}
function failSimOn(){var c=document.getElementById("failSim");return !!(c&&c.checked);}
function realCamOn(){var c=document.getElementById("realCam");return !!(c&&c.checked);}
var fmtAmt=OHM.fmtAmt;
var parseAmt=OHM.parseAmt;
function validAmt(n){return OHM.checkAmount(n,S.method,METHODS).ok;}
function amtMsg(){return OHM.checkAmount(S.amount,S.method,METHODS).msg;}
function curStep(){return OHM.stepOf(S.view);}
function paintToast(){
  var old=document.querySelectorAll(".toast");for(var i=0;i<old.length;i++)old[i].remove();
  var live=document.getElementById("live");
  if(live){live.textContent="";if(S.toastMsg)setTimeout(function(){live.textContent=S.toastMsg;},50);}
  if(S.toastMsg){var t=document.createElement("div");t.className="toast";t.setAttribute("aria-hidden","true");t.textContent=S.toastMsg;var st=document.getElementById("stage");if(st)st.appendChild(t);}
}
function toast(msg){S.toastMsg=msg;paintToast();if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(function(){S.toastMsg="";paintToast();},5000);}
function freeThumb(side){var f=S[side];if(f&&f.thumb&&f.thumb.indexOf("blob:")===0){try{URL.revokeObjectURL(f.thumb);}catch(e){}}}
function focusView(){var t=S.view==="camera"?document.querySelector(".cam .shutter"):document.querySelector("#stage h1");if(!t)return;if(t.tagName==="H1")t.setAttribute("tabindex","-1");try{t.focus({preventScroll:true});}catch(e){}}
function stopStream(){if(S.stream){try{S.stream.getTracks().forEach(function(t){t.stop();});}catch(e){}S.stream=null;}}
function iconCheck(){return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
/* One logo for every viewport: assets/oanda-logo-flat-nav.svg. Size is set per shell in CSS. */
function logoHTML(){return '<img class="logo" src="assets/oanda-logo-flat-nav.svg" alt="OANDA" />';}
function iconClock(){return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2.2"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
function iconInfo(){return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2.2"/><path d="M12 11v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="8" r="1.3" fill="currentColor"/></svg>';}
function iconWarn(){return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4 21 20H3L12 4Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.2" fill="currentColor"/></svg>';}
function iconShield(){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 2.6v5.2c0 4.6-3 8-7 10.2C8 18.8 5 15.4 5 10.8V5.6L12 3Z" stroke="#35765C" stroke-width="1.9" stroke-linejoin="round"/><path d="M9 11.6l2.1 2.1L15.4 9.4" stroke="#0B8A5F" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
function iconLock(){return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 118 0v3" stroke="currentColor" stroke-width="2"/></svg>';}

/* ================= Focus management — trap + return (WCAG 2.2) ================= */
function saveReturnFocus(el){
  var t=el||document.activeElement;
  if(t&&t!==document.body)S._returnFocus=t;
}
function restoreFocus(){
  var t=S._returnFocus; S._returnFocus=null;
  if(t&&document.contains(t)){try{t.focus({preventScroll:true});}catch(e){try{t.focus();}catch(e2){}}}
}
function overlayEl(){
  /* The open dialog card or confirmation sheet — sheet on mobile, modal card on desktop */
  return document.querySelector(".sheet")||document.querySelector(".modalcard");
}
function focusablesIn(container){
  if(!container)return [];
  var nodes=container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  var out=[];
  for(var i=0;i<nodes.length;i++){var n=nodes[i];if(n.offsetParent!==null||n===document.activeElement)out.push(n);}
  return out;
}
function trapTab(e){
  var container=overlayEl(); if(!container)return;
  var items=focusablesIn(container); if(!items.length)return;
  var first=items[0], last=items[items.length-1], active=document.activeElement;
  if(e.shiftKey){
    if(active===first||!container.contains(active)){e.preventDefault();last.focus();}
  }else{
    if(active===last||!container.contains(active)){e.preventDefault();first.focus();}
  }
}
function closeDialog(){
  var card=document.querySelector(".modalcard");
  var overlay=card?card.closest(".overlay"):null;
  S.dialog=null; S._focusDlg=false;
  if(card&&overlay&&!S.sheet){
    card.classList.add("exiting"); overlay.classList.add("exiting");
    setTimeout(function(){render();restoreFocus();},180);
  }else{render();restoreFocus();}
}
function closeSheet(){
  var sheetEl=overlayEl();
  var overlay=sheetEl?sheetEl.closest(".overlay"):null;
  S.sheet=false; S._focusSheet=false;
  if(sheetEl&&overlay){
    sheetEl.classList.add("exiting"); overlay.classList.add("exiting");
    setTimeout(function(){render();restoreFocus();},180);
  }else{render();restoreFocus();}
}

/* ================= Navigation & mode ================= */
function doGo(view){
  if(!OHM.canGo(S.view,view)&&window.console)console.warn("Unexpected navigation "+S.view+" -> "+view);
  if(S.view==="camera"&&view!=="camera")stopStream();
  clearTimers(); S.view=view; S.sheet=false; S.dialog=null; S.menuOpen=false; S._focusSheet=false; S._focusDlg=false; S._returnFocus=null;
  if(view==="processing")S.procStep=0;
  if(view==="camera")S.cam={side:"front",locked:false,flash:false};
  render();
  if(view==="processing")runProcessing();
  if(view==="camera")startCamera();
  try{window.scrollTo({top:0,behavior:"instant"});}catch(e){window.scrollTo(0,0);}
}
function go(view){
  /* View exit: fade the outgoing view out over 135ms before the new view
     fades in, so screens never hard-cut. The exiting view stops absorbing
     clicks immediately (pointer-events:none via .stage-exiting). */
  if(S._exiting)return;
  if(view===S.view){doGo(view);return;}
  var stageEl=document.getElementById("stage");
  var fadeEl=stageEl?(stageEl.querySelector(".fadein")||stageEl.querySelector(".cam")):null;
  var hasCurrent=!!fadeEl;
  var reduceMotion=false;
  try{reduceMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(e){}
  if(!hasCurrent||reduceMotion){doGo(view);return;}
  S._exiting=true;
  if(S.view==="camera"&&view!=="camera")stopStream();
  clearTimers();
  if(fadeEl)fadeEl.classList.add("view-exiting");
  stageEl.classList.add("stage-exiting");
  setTimeout(function(){
    S._exiting=false;
    stageEl.classList.remove("stage-exiting");
    doGo(view);
  },135);
}
function setMode(m){
  S.mode=m;
  var next=(m==="auto")?detectDevice():m;
  S.detected=detectDevice();
  if(next!==S.dev){
    if(S.view==="camera"){stopStream();clearTimers();S.view="action";S.sheet=false;S.dialog=null;}
    S.dev=next; render();
  } else syncChrome();
}
function applyAutoDetection(){
  var d=detectDevice(); S.detected=d;
  if(S.mode==="auto"&&d!==S.dev){
    if(S.view==="camera"){stopStream();clearTimers();S.view="action";S.sheet=false;S.dialog=null;}
    S.dev=d; render();
  } else syncChrome();
}
function setToolbarHidden(hidden){
  S.toolbarHidden=!!hidden;
  syncChrome();
  /* Keep keyboard focus reachable: the button just used is now hidden */
  try{
    if(S.toolbarHidden){var sb=document.getElementById("showToolbarBtn");if(sb)sb.focus({preventScroll:true});}
    else{var hb=document.querySelector('[data-act="hide-toolbar"]');if(hb)hb.focus({preventScroll:true});}
  }catch(e){}
}
function restart(){
  stopStream();clearTimers();if(toastTimer){clearTimeout(toastTimer);toastTimer=null;}
  freeThumb("front");freeThumb("back");S.view="action";S.fails=0;S.front=null;S.back=null;S.frontErr="";S.backErr="";S.source=null;S.procStep=0;
  S.cam={side:"front",locked:false,flash:false};S.amount=500;S.custom="";S.method="ach";S.amountErr=false;S.sheet=false;S.dialog=null;
  S.phoneVal="";S.phoneErr=false;S.toastMsg="";S.menuOpen=false;S._returnFocus=null;S._lastRenderKey=null;render();
  try{window.scrollTo({top:0,behavior:"smooth"});}catch(e){}
}

/* ================= Processing ================= */
function runProcessing(){
  later(function(){S.procStep=1;render();},900);
  later(function(){S.procStep=2;render();},1800);
  later(function(){S.procStep=3;render();},2700);
  later(function(){
    var r=OHM.afterProcessing(S.source,failSimOn(),S.fails);S.fails=r.fails;go(r.view);
  },3400);
}

/* ================= Camera ================= */
function startCamera(){
  if(!realCamOn())return;
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error("unsupported");
    navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}}).then(function(stream){
      if(S.view!=="camera"||S.dev!=="mobile"){try{stream.getTracks().forEach(function(t){t.stop();});}catch(e){}return;}
      S.stream=stream;var v=document.getElementById("camVideo");if(v){try{v.srcObject=stream;}catch(e){}}
    },function(){if(S.view==="camera")toast("Camera unavailable — showing a simulated view");});
  }catch(e){toast("Camera unavailable — showing a simulated view");}
}
function shutter(){
  if(S.cam.locked)return; S.cam.locked=true; render();
  later(function(){
    if(S.cam.side==="front"){S.cam.side="back";S.cam.locked=false;render();toast("Front captured");}
    else{S.source="scan";go("processing");}
  },700);
}

/* ================= Upload ================= */
function openBrowse(side){pendingSide=side;var inp=document.getElementById("fileInput");if(inp){inp.value="";inp.click();}}
function handleFile(side,file){
  if(!file)return;
  var max=10*1024*1024,name=file.name||"file",lower=name.toLowerCase();
  var okType=(file.type==="image/jpeg"||file.type==="image/png"||file.type==="application/pdf")||/\.jpe?g$/.test(lower)||/\.png$/.test(lower)||/\.pdf$/.test(lower);
  if(file.size>max){S[side+"Err"]="That file is over 10 MB. Try a smaller photo.";render();return;}
  if(!okType){S[side+"Err"]="That file type isn't supported. Use a JPG, PNG or PDF.";render();return;}
  S[side+"Err"]="";
  var isPdf=(file.type==="application/pdf")||/\.pdf$/.test(lower);
  freeThumb(side);
  if(isPdf){S[side]={name:name,thumb:null,pdf:true};render();return;}
  try{S[side]={name:name,thumb:URL.createObjectURL(file),pdf:false};render();}
  catch(e){S[side+"Err"]="We couldn't read that file. Try another photo.";render();}
}
function sampleID(label,sub){
  var c=document.createElement("canvas");c.width=480;c.height=300;var x=c.getContext("2d");if(!x)return "";
  var g=x.createLinearGradient(0,0,0,300);g.addColorStop(0,"#FFFFFF");g.addColorStop(1,"#F5F5F7");
  x.fillStyle=g;x.fillRect(0,0,480,300);
  x.strokeStyle="rgba(0,0,0,.06)";x.lineWidth=2;x.strokeRect(1,1,478,298);
  x.fillStyle="#3A3A3C";x.font="600 15px Arial";x.fillText("DRIVER'S LICENSE",28,42);
  x.fillStyle="#86868B";x.font="600 11px Arial";x.fillText(label,398,42);
  x.fillStyle="#E8E8ED";x.fillRect(28,72,96,122);
  x.fillStyle="#AEAEB2";x.font="48px Arial";x.fillText("☺",52,152);
  x.fillStyle="#1D1D1F";x.font="700 24px Arial";x.fillText("ALEX SAMPLE",152,112);
  x.fillStyle="#6E6E73";x.font="16px Arial";x.fillText(sub,152,142);x.fillText("Demo image generated in your browser",152,170);
  x.fillStyle="#D1D1D6";x.fillRect(152,208,240,9);x.fillRect(152,232,168,9);
  return c.toDataURL("image/png");
}
function useSamples(){freeThumb("front");freeThumb("back");
  S.front={name:"sample-id-front.png",thumb:sampleID("FRONT","Driver's license · Front"),pdf:false};
  S.back={name:"sample-id-back.png",thumb:sampleID("BACK","Driver's license · Back"),pdf:false};
  S.frontErr="";S.backErr="";toast("Sample images added");
}

/* ================= Trackers ================= */
function trackerDesk(){
  var cur=curStep(),allDone=(S.view==="funded"),subs=["Submitted","","",""],html='<div class="tracker" role="list" aria-label="Application progress">';
  for(var i=0;i<4;i++){
    var done=allDone||i<cur,isCur=!allDone&&i===cur,cls=done?"done":(isCur?"cur":""),inner=done?"✓":String(i+1),sub=subs[i];
    if(!done&&isCur)sub="In progress"; if(done&&i>0)sub="Complete";
    html+='<div class="tstep '+cls+'" role="listitem"'+(isCur?' aria-current="step"':"")+'><div class="tcircle" aria-hidden="true">'+inner+'</div><div class="tlabel">'+STEP_LABELS[i]+'</div>'+(sub?'<div class="tsub">'+sub+'</div>':'<div class="tsub">&nbsp;</div>')+'</div>';
    if(i<3)html+='<div class="tline'+(i<cur||allDone?" done":"")+'" aria-hidden="true"></div>';
  }
  return html+'</div>';
}
function trackerMob(){
  /* Same four steps as desktop (Application / Verify ID / Review /
     Fund & trade): "Step N of 4" + four pills — done mint, current
     bright green, upcoming grey. Funded: all four done. */
  var cur=curStep(),allDone=(S.view==="funded"),stepNum=cur+1;
  var html='<div class="mtracker step-row"><p class="step-text">Step '+stepNum+' of 4</p><div class="step-pills" aria-hidden="true">';
  for(var i=0;i<4;i++){
    var cls=(allDone||i<cur)?"done":(i===cur?"active":"");
    html+='<span class="'+cls+'"></span>';
  }
  html+='</div><span class="visually-hidden">'+(allDone?"All four steps complete.":"Current step: "+STEP_LABELS[cur]+".")+'</span></div>';
  return html;
}
/* ================= Shared bits ================= */
function failBanner(){
  if(S.fails<2)return "";
  return '<div class="banner banner-red banner-flush" role="alert"><span aria-hidden="true">⚠</span><span><strong>Scanning didn\'t work twice,</strong> so upload is now the recommended option.</span></div>';
}
function trustLine(){
  return '<p class="shield-line">'+iconShield()+'<span>Encrypted in transit and at rest.<button type="button" class="btn-t" data-act="open-why">Why we ask for this</button></span></p>';
}
function stuckCard(){
  return '<section class="card sidecard card-pad"><h3>Stuck?</h3><p class="muted small">No camera, or an ID we can\'t read? Upload photos instead, or chat with us and we\'ll walk you through it.</p><button type="button" class="btn-t btn-flush" data-act="open-chat">Chat with support →</button></section>';
}
function lockedCard(){
  return '<section class="card locked card-pad" aria-disabled="true"><h3 class="row-center"><span class="inline-flex" aria-hidden="true">'+iconLock()+'</span>Up next: review, then fund</h3><p class="muted small mt-8">We\'ll review your ID once it\'s verified — then you can add funds and start trading.</p></section>';
}
/* ================= View: Action (12) ================= */
function vAction(){
  if(S.dev==="mobile"){
    /* Attached iPhone frame: step row, flat grey license card, copy, buttons in footer */
    return '<div class="fadein m-action">'+failBanner()+trackerMob()
      +'<div class="idcard-wrap"><div class="idcard-flat" id="idCard" aria-hidden="true"><div class="id-label">DRIVER\'S LICENSE</div><div class="id-photo"></div><span class="id-ln id-ln--1"></span><span class="id-ln id-ln--2"></span><span class="id-ln id-ln--3"></span><span class="id-ln id-ln4 id-ln--4"></span><span class="id-glare"></span><span class="scan-corner tl"></span><span class="scan-corner tr"></span><span class="scan-corner bl"></span><span class="scan-corner br"></span><span class="id-scanline"></span><span class="scan-badge"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5 5L20 6.5" stroke="#0B0B0B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div></div>'
      +'<h1 class="m-h1">Verify your identity</h1>'
      +'<p class="m-lede">We need to check that no one else is pretending to be you. It\'s about keeping your account safe.</p>'
      +'<p class="m-need"><strong>You\'ll need:</strong> a driver\'s license or state ID (front and back), or a passport · good light.</p>'
      +'<p class="m-trust"><svg class="shield-draw" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 18.6 5.6v5.1c0 4.5-2.8 7.9-6.6 9.7-3.8-1.8-6.6-5.2-6.6-9.7V5.6Z" stroke="#757575" stroke-width="1.7" stroke-linejoin="round"/></svg><span>Your data is protected.</span><button type="button" class="quiet-link" data-act="open-why">Why we ask</button></p>'
      +'</div>';
  }
  /* Attached desktop frame: tracker card, then one tall card — pill, heading,
     lede, centred QR, Upload / Text me link. Nothing else. */
  return '<div class="fadein">'+trackerDesk()+failBanner()
    +'<section class="card action-card"><span class="pill pill-amber">'+iconInfo()+'Action needed</span>'
    +'<h1 class="action-h2">Verify your identity</h1>'
    +'<p class="action-lede">We need to check that no one else is pretending to be you.</p>'
    +'<p class="visually-hidden">Scan the QR code with your phone to photograph your ID, or upload photos from this computer.</p>'
    +'<div class="qr-centre"><canvas id="qr" width="165" height="165" role="img" aria-label="QR code. Scan it with your phone camera to continue ID scanning on your phone"></canvas></div>'
    +'<div class="action-btns"><button type="button" class="btn btn-p action-btn" data-go="upload">Upload</button><button type="button" class="btn btn-s action-btn action-btn-wide" data-act="open-text">Text me link</button></div>'
    +'<p class="action-quiet"><button type="button" class="quiet-link" data-act="open-why">Why we ask for this</button><span aria-hidden="true">·</span><button type="button" class="quiet-link" data-act="open-chat">Chat with support</button></p>'
    +'</section></div>';
}

/* ================= View: Upload ================= */
function dzHTML(side,title){
  var f=S[side],err=S[side+"Err"],cls="dz"+(f?" ok":"")+(err?" err":""),inner="";
  if(f){
    var thumb=f.pdf?'<span class="pdfic" aria-hidden="true"><svg width="36" height="36" viewBox="0 0 24 24" fill="none"><path d="M7 2h7l5 5v15H7z" stroke="currentColor" stroke-width="1.6"/><path d="M14 2v5h5" stroke="currentColor" stroke-width="1.6"/></svg></span>':'<img src="'+esc(f.thumb)+'" alt="" />';
    inner='<div class="dzfile">'+thumb+'<div><div class="fname">'+esc(f.name)+'</div><div class="oklab">✓ '+title+' added</div></div><button type="button" class="dzremove" data-act="remove-file" data-side="'+side+'" aria-label="Remove '+title.toLowerCase()+' file">✕</button></div>';
  }else{
    inner='<div class="dzicon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M12 16V4m0 0L7 9m5-5l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div><h3>'+title+'</h3><p class="muted small">Drop a photo here, or browse.</p><p class="muted small">JPG, PNG or PDF · max 10 MB</p>';
  }
  if(err)inner+='<p class="dzerr" role="alert">'+esc(err)+'</p>';
  return '<div class="'+cls+'"'+(f?"":' tabindex="0" role="button" aria-label="Upload '+title.toLowerCase()+'"')+' data-dz="'+side+'">'+inner+'</div>';
}
function submitBtnHTML(){var ready=!!(S.front&&S.back);return '<button type="button" class="btn btn-p btn-block" data-act="submit-upload"'+(ready?"":" disabled")+'>Submit for review</button>';}
function vUpload(){
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<button type="button" class="btn-t backlink btn-flush" data-go="action">← Back</button>'
    +'<section class="card mt-8"><h1 class="fs-24">Upload photos of your ID</h1><p class="muted mt-8">Straight-on photos, all four corners visible, no glare.</p>'
    +dzHTML("front","Front of ID")+dzHTML("back","Back of ID")
    +'<div class="mt-16"><button type="button" class="btn-t btn-flush" data-act="sample-images">Use sample images (demo)</button></div>'
    +(S.dev==="desktop"?'<div class="mt-8">'+submitBtnHTML()+'</div>':"")+'</section></div>';
}

/* ================= View: Camera ================= */
function vCamera(){
  var front=S.cam.side==="front",stepLabel=front?"Step 1 of 2 · Front":"Step 2 of 2 · Back";
  var bg=realCamOn()?'<video id="camVideo" autoplay playsinline muted aria-hidden="true"></video>':'<div class="camsim" aria-hidden="true"></div>';
  return '<div class="cam" role="dialog" aria-modal="true" aria-label="ID scanner">'+bg+(S.cam.flash?'<div class="camflash"></div>':"")
    +'<div class="camtop"><button type="button" class="cambtn" data-act="close-camera" aria-label="Close scanner">✕</button><span class="camstep">'+stepLabel+'</span><button type="button" class="cambtn'+(S.cam.flash?" on":"")+'" data-act="flash" aria-label="Toggle flash" aria-pressed="'+S.cam.flash+'">⚡</button></div>'
    +'<div class="cammid"><div class="camframe'+(S.cam.locked?" got":"")+'" aria-hidden="true"><span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>'+(S.cam.locked?"":'<div class="scanline"></div>')+'</div><p class="camhint">'+(S.cam.locked?"Hold still… got it":"Fit the "+(front?"front":"back")+" of your ID inside the frame")+'</p></div>'
    +'<div class="cambot"><button type="button" class="shutter" data-act="shutter" aria-label="Take photo of '+(front?"front":"back")+' of ID"></button><button type="button" class="btn-t" data-go="upload">Upload a photo instead</button></div></div>';
}

/* ================= View: Processing ================= */
function vProcessing(){
  var steps=["Checking image quality","Reading your ID","Matching your application details"],lis="";
  for(var i=0;i<3;i++){
    var st=i<S.procStep?"done":(i===S.procStep?"doing":"");
    var ic=i<S.procStep?'<span class="ckdone"><svg class="draw-check" width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>':(i===S.procStep?'<span class="mini" aria-hidden="true"></span>':'<span class="cdot2" aria-hidden="true"></span>');
    lis+='<li class="'+st+'"><span class="st-ic">'+ic+'</span><span>'+steps[i]+'</span></li>';
  }
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())+'<section class="card procwrap"><div class="spinner" aria-hidden="true"></div><div class="static-check" role="status"><span class="sc-dot" aria-hidden="true"></span>Checking your ID…</div><h1 class="fs-24">Checking your ID</h1><p class="muted mt-8">This usually takes a few seconds.</p><ul class="psteps">'+lis+'</ul></section></div>';
}

/* ================= View: Failed ================= */
function vFailed(){
  var second=S.fails>=2;
  var retryBtn=S.dev==="mobile"?'<button type="button" class="btn '+(second?"btn-s":"btn-p")+'" data-go="camera">Try scanning again</button>':'<button type="button" class="btn '+(second?"btn-s":"btn-p")+'" data-act="sim-scan">Try scanning again</button>';
  var upBtn='<button type="button" class="btn '+(second?"btn-p":"btn-s")+'" data-go="upload">Upload a photo instead</button>';
  var failPara=second?'<p class="muted mt-8">Let\'s switch to a photo upload — same checks, nothing lost.</p>':"";
  var failTips=second?"":'<ul class="checklist mt-8"><li><span class="ck">1</span><span>Put your ID on a dark, flat surface</span></li><li><span class="ck">2</span><span>Keep it out of direct light to avoid glare</span></li><li><span class="ck">3</span><span>Make sure all four corners are inside the frame</span></li></ul>';
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card card-sm"><span class="pill pill-red">'+iconWarn()+'Scan didn\'t go through</span><h1 class="fs-24 mt-16">'+(second?"Let's try a photo upload":"We couldn't read your ID")+'</h1>'+failPara+failTips
    +'<div class="btnrow">'+(second?upBtn+retryBtn:retryBtn+upBtn)+'</div>'+(second?'<div><button type="button" class="btn-t btn-flush" data-act="open-chat">Chat with support</button></div>':"")+'</section></div>';
}

/* ================= View: Review (13) ================= */
function vReview(){
  var received=(S.source==="upload"&&S.front&&S.back)?"✓ ID received: "+esc(S.front.name)+", "+esc(S.back.name):"✓ ID received from your phone scan";
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card card-md"><span class="pill pill-amber">'+iconClock()+'Under review</span><h1 class="fs-24 mt-16">Thanks, Alex. We\'re checking your ID</h1><p class="muted mt-8">'+esc(OHC.reviewNote)+'</p><div class="banner banner-green mt-16"><span>'+received+'</span></div><h3 class="fs-16 mt-24">While you wait</h3><ul class="checklist"><li><span class="ck">'+iconCheck()+'</span><span>Try the practice account</span></li></ul><div class="btnrow"><button type="button" class="btn btn-s" data-act="practice">Open practice account</button></div></section></div>';
}

/* ================= View: Verified (14) ================= */
function addBtnHTML(){var label=validAmt(S.amount)?"Add "+fmtAmt(S.amount):"Add funds";return '<button type="button" class="btn btn-p btn-block" data-act="add-funds"><span class="add-label">'+label+'</span></button>';}
function vVerified(){
  var chips=[100,500,1000,5000].map(function(v){var sel=S.custom===""&&S.amount===v;return '<button type="button" class="chipbtn'+(sel?" sel":"")+'" data-act="chip" data-amt="'+v+'" aria-pressed="'+sel+'">'+fmtAmt(v)+'</button>';}).join("");
  var methods=Object.keys(METHODS).map(function(k){var m=METHODS[k],sel=S.method===k;return '<button type="button" class="method'+(sel?" sel":"")+'" role="radio" aria-checked="'+sel+'" data-act="method" data-m="'+k+'"><span class="radio" aria-hidden="true"></span><span><strong>'+m.name+'</strong><span>'+m.sub+'</span></span></button>';}).join("");
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card card-md"><span class="pill pill-green">'+iconCheck()+'Verified</span><h1 class="fs-24 mt-16">You\'re approved, Alex. Add funds to start trading.</h1><h3 class="fs-16 mt-24">How much do you want to add?</h3><div class="chips">'+chips+'</div><label class="small muted field-label" for="customAmt">Other amount (USD)</label><input class="amtinput'+(S.amountErr?" bad":"")+'" id="customAmt" type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 250" value="'+esc(S.custom)+'"'+(S.amountErr?' aria-invalid="true" aria-describedby="amtErr"':"")+' />'+(S.amountErr?'<p class="amt-err" id="amtErr" role="alert"><span aria-hidden="true">⚠</span><span>'+esc(amtMsg())+'</span></p>':"")+'<h3 class="fs-16 mt-24">Payment method</h3><div class="methods" role="radiogroup" aria-label="Payment method">'+methods+'</div><p class="fine-print mt-16">'+esc(METHODS[S.method].note+' '+OHC.riskLine)+'</p>'+(S.dev==="desktop"?'<div class="mt-16">'+addBtnHTML()+'</div>':"")+'</section></div>';
}

/* ================= View: Funded ================= */
function vFunded(){
  var m=METHODS[S.method];
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card center-col card-done"><div class="success-ic" aria-hidden="true"><svg class="success-check" width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5 5L20 6.5" stroke="#35765C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h1 class="fs-24 mt-16">You\'re ready to trade</h1><p class="muted lede-center">'+fmtAmt(S.amount)+' is on its way via '+m.short+'. We\'ll notify you when it arrives.</p><div class="btnrow center"><button type="button" class="btn btn-p" data-act="platform">Open the trading platform</button><button type="button" class="btn btn-s" data-act="restart">Restart prototype</button></div></section></div>';
}
function viewHTML(){
  switch(S.view){case "upload":return vUpload();case "processing":return vProcessing();case "failed":return vFailed();case "review":return vReview();case "verified":return vVerified();case "funded":return vFunded();case "camera":return trackerMob();default:return vAction();}
}
function footerHTML(){
  if(S.view==="action"){
    var scanBtn='<button type="button" class="btn '+(S.fails>=2?"btn-s btn-navy":"btn-p")+' btn-block scan-hold" data-go="camera"><span class="hold-fill" aria-hidden="true"></span><span class="hold-label">Scan my ID</span></button>';
    if(S.fails>=2)return '<button type="button" class="btn btn-p btn-block" data-go="upload">Upload a photo</button>'+scanBtn;
    return scanBtn+'<button type="button" class="btn btn-s btn-navy btn-block" data-go="upload">Upload a photo</button>';
  }
  if(S.view==="upload")return submitBtnHTML();
  if(S.view==="verified")return addBtnHTML();
  return "";
}

/* ================= Overlays ================= */
function confirmInner(){
  var m=METHODS[S.method];
  return '<h3 class="fs-20">Confirm deposit</h3><div class="confirm-amt">'+fmtAmt(S.amount)+'</div><dl class="dlist"><div class="row"><dt>Method</dt><dd>'+m.name+'</dd></div><div class="row"><dt>Arrives</dt><dd>'+m.arrives+'</dd></div><div class="row"><dt>Fee</dt><dd>'+m.fee+'</dd></div><div class="row"><dt>To</dt><dd>OANDA live account</dd></div></dl><p class="fine-print mt-16">'+esc(OHC.confirmNote(m))+' '+esc(OHC.riskLine)+'</p><div class="stack-actions"><button type="button" class="btn btn-p btn-block" data-act="confirm-deposit">Confirm deposit</button><button type="button" class="btn-t btn-block center-self" data-act="close-sheet">Cancel</button></div>';
}
function dialogInner(){
  if(S.dialog==="text"){
    return '<h3 id="dlgTitle">Text me a link</h3><p class="muted">We\'ll text you a link to open the scanner on your phone.</p><label class="small field-label" for="phoneInput">Mobile number (US)</label><input class="amtinput'+(S.phoneErr?" bad":"")+'" id="phoneInput" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(555) 123-4567" value="'+esc(S.phoneVal)+'"'+(S.phoneErr?' aria-invalid="true" aria-describedby="phoneHint"':"")+' />'+(S.phoneErr?'<p class="small field-error" id="phoneHint">Enter a valid 10-digit US number.</p>':"")+'<div class="btnrow"><button type="button" class="btn btn-p" data-act="send-link">Send link</button><button type="button" class="btn btn-s" data-act="close-dialog">Cancel</button></div>';
  }
  if(S.dialog==="why"){
    var w=OHC.why;
    return '<h3 id="dlgTitle">'+esc(w.title)+'</h3>'+w.paragraphs.map(function(p,i){return '<p'+(i?' class="mt-8"':'')+'><strong>'+esc(p.h)+'</strong> '+esc(p.t)+'</p>';}).join("")+'<p class="fine-print mt-16">'+esc(w.footer)+'</p><div class="btnrow"><button type="button" class="btn btn-p" data-act="close-dialog">Got it</button></div>';
  }
  return '<h3 id="dlgTitle">Chat with support</h3><p class="muted">A support agent can help you finish verifying — including options if you have no photo ID.</p><div class="btnrow"><button type="button" class="btn btn-p" data-act="close-dialog">Close</button></div>';
}
function overlaysHTML(){
  var html="";
  if(S.sheet){
    if(S.dev==="mobile"){
      html+='<div class="overlay"><div class="scrim" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Confirm deposit"><div class="grab-wrap" aria-hidden="true"><div class="grab"></div></div>'+confirmInner()+'</div></div>';
    }else{
      html+='<div class="overlay"><div class="scrim" data-act="close-sheet"></div><div class="modal-wrap"><div class="modalcard" role="dialog" aria-modal="true" aria-label="Confirm deposit">'+confirmInner()+'</div></div></div>';
    }
  }
  if(S.dialog){
    html+='<div class="overlay"><div class="scrim" data-act="close-dialog"></div><div class="modal-wrap"><div class="modalcard dlg" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">'+dialogInner()+'</div></div></div>';
  }
  if(S.toastMsg)html+='<div class="toast" aria-hidden="true">'+esc(S.toastMsg)+'</div>';
  return html;
}

/* ================= Native shells ================= */
function deskShell(){
  var support=(S.view==="action")?"":'<p class="desk-support"><button type="button" class="quiet-link" data-act="open-chat">Chat with support</button></p>';
  return '<div class="shell-desktop"><header class="app-nav"><div class="app-nav-in">'+logoHTML()+'</div></header><div class="app-main">'+viewHTML()+support+'</div>'+overlaysHTML()+'</div>';
}
function mobShell(){
  var foot=footerHTML();
  var menu=S.menuOpen?menuHTML():"";
  return '<div class="shell-mobile'+(S.view==="action"?" is-action":"")+'"><header class="m-nav"><div class="m-nav-in">'+logoHTML()
    +'<button type="button" class="menu-btn'+(S.menuOpen?" open":"")+'" data-act="toggle-menu" aria-label="'+(S.menuOpen?"Close menu":"Open menu")+'" aria-expanded="'+S.menuOpen+'"><span class="line"></span><span class="line"></span><span class="line"></span></button></div>'+menu+'</header><div class="m-body">'+viewHTML()+'</div>'
    +(foot?'<div class="m-footer"><div class="m-footer-in">'+foot+'</div></div>':"")
    +(S.view==="camera"?vCamera():"")+overlaysHTML()+'</div>';
}

/* ================= Render ================= */
function syncChrome(){
  var tb=document.getElementById("prototypeToolbar")||document.querySelector(".toolbar");
  /* Hidden toolbar: collapse its reserved height so backwards app shells go truly
     full-viewport and their sticky headers sit flush at the top */
  if(tb)tb.hidden=!!S.toolbarHidden;
  var showBtn=document.getElementById("showToolbarBtn");
  if(showBtn){
    showBtn.hidden=!S.toolbarHidden;
    showBtn.setAttribute("aria-expanded",S.toolbarHidden?"false":"true");
  }
  var hideBtn=document.querySelector('[data-act="hide-toolbar"]');
  if(hideBtn)hideBtn.setAttribute("aria-expanded",S.toolbarHidden?"false":"true");
  document.body.classList.toggle("toolbar-hidden",!!S.toolbarHidden);
  if(tb){try{document.documentElement.style.setProperty("--toolbar-h",(S.toolbarHidden?0:tb.offsetHeight)+"px");}catch(e){}}
  var crumb=document.getElementById("crumb");
  if(crumb)crumb.textContent=(CRUMB[S.view]||"")+" · "+(S.dev==="desktop"?"Desktop":"Mobile");
  var badge=document.getElementById("detectBadge");
  if(badge){
    var w=window.innerWidth||0;
    var modeLabel=S.mode==="auto"?"Auto":(S.mode==="desktop"?"Desktop":"Mobile");
    var devLabel=S.dev==="desktop"?"Desktop":"Mobile";
    badge.innerHTML=(S.mode==="auto"?"<b>Auto · "+devLabel+"</b> · "+esc(platformLabel())+" · "+w+"px":"<b>"+modeLabel+" preview</b> · detected "+S.detected);
  }
  var demoScan=document.getElementById("demoScanBtn");
  if(demoScan)demoScan.hidden=!(S.view==="action"&&S.dev==="desktop");
  var demoApprove=document.getElementById("demoApproveBtn");
  if(demoApprove)demoApprove.hidden=!(S.view==="review");
  var btns=document.querySelectorAll('[data-act="set-mode"]');
  for(var i=0;i<btns.length;i++)btns[i].setAttribute("aria-pressed",btns[i].getAttribute("data-mode")===S.mode?"true":"false");
  document.body.setAttribute("data-dev",S.dev);
  document.body.setAttribute("data-mode",S.mode);
}
function scanURL(){
  /* Served over http(s): scanning opens this same prototype in the scanner. From file:// there is no URL a phone can reach, so use a clearly fake demo address. */
  return /^https?:$/.test(location.protocol)?location.href.split("#")[0]+"#scan":"https://hub.example.com/verify#scan";
}
function drawQR(){
  var c=document.getElementById("qr");if(!c||!c.getContext||typeof qrcode!=="function")return;
  var qr=qrcode(0,"M");qr.addData(scanURL());qr.make();
  var n=qr.getModuleCount(),quiet=3,cell=Math.max(2,Math.floor(c.width/(n+quiet*2))),size=cell*(n+quiet*2);
  c.width=size;c.height=size;c.style.width=size+"px";c.style.height=size+"px";
  var x=c.getContext("2d");if(!x)return;x.fillStyle="#FFFFFF";x.fillRect(0,0,size,size);x.fillStyle="#121416";
  for(var r=0;r<n;r++)for(var col=0;col<n;col++)if(qr.isDark(r,col))x.fillRect((col+quiet)*cell,(r+quiet)*cell,cell,cell);
}
function afterRender(){
  if(S.view==="action"&&S.dev==="desktop")drawQR();
  var v=document.getElementById("camVideo");if(v&&S.stream){try{v.srcObject=S.stream;}catch(e){}}
  if(S.sheet&&!S._focusSheet){S._focusSheet=true;var b=document.querySelector('[data-act="confirm-deposit"]');if(b)b.focus();}
  if(S.dialog&&!S._focusDlg){S._focusDlg=true;var inp=document.getElementById("phoneInput");if(inp){inp.focus();try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(e){}}else{var cb=document.querySelector('.dlg [data-act="close-dialog"]');if(cb)cb.focus();}}
}
function render(){
  var stage=document.getElementById("stage");if(!stage)return;
  var stepNow=curStep();
  var isFunded=(S.view==="funded");
  var advanced=stepNow>S._lastStep||(isFunded&&!S._fundedSeen);
  if(!isFunded)S._fundedSeen=false;
  var viewChanged=!!S._lastView&&S._lastView!==S.view;S._lastView=S.view;
  var renderKey=S.dev+":"+S.view;
  stage.innerHTML=S.dev==="desktop"?deskShell():mobShell();
  /* Same view re-rendered (menu, toast, chip, processing tick): stay settled,
     don't replay the entrance stagger. */
  if(renderKey===S._lastRenderKey)stage.classList.add("no-enter");else stage.classList.remove("no-enter");
  S._lastRenderKey=renderKey;
  if(advanced){
    var trk=stage.querySelector(".tracker")||stage.querySelector(".mtracker");
    if(trk)trk.classList.add("just-advanced");
    if(isFunded)S._fundedSeen=true;
  }
  S._lastStep=stepNow;
  syncChrome();afterRender();
  if(viewChanged)focusView();
}

function menuHTML(){
  return '<nav class="menu-sheet" aria-label="Menu"><button type="button" class="menu-item" data-act="menu-account">Account</button><button type="button" class="menu-item" data-act="open-chat">Support</button><button type="button" class="menu-item" data-act="menu-logout">Log out</button></nav>';
}
function syncMenuDom(){
  /* Toggle in place: same button node, so the three lines spring into
     an X (and back) instead of snapping on a re-render. */
  var btn=document.querySelector(".menu-btn");
  if(!btn){render();return;}
  btn.classList.toggle("open",S.menuOpen);
  btn.setAttribute("aria-expanded",String(S.menuOpen));
  btn.setAttribute("aria-label",S.menuOpen?"Close menu":"Open menu");
  var header=btn.closest(".m-nav");if(!header)return;
  var existing=header.querySelector(".menu-sheet");
  if(S.menuOpen&&!existing)header.insertAdjacentHTML("beforeend",menuHTML());
  if(!S.menuOpen&&existing)existing.remove();
}

/* ================= Actions ================= */
function simScan(){S.source="desktop-scan";go("processing");toast("Phone scan finished. This page updated on its own");}
function openDialog(name,el){saveReturnFocus(el);S.menuOpen=false;S.dialog=name;S._focusDlg=false;render();}
function handleAct(act,el){
  switch(act){
    case "restart":restart();break;
    case "hide-toolbar":setToolbarHidden(true);break;
    case "show-toolbar":setToolbarHidden(false);break;
    case "set-mode":setMode(el.getAttribute("data-mode"));break;
    case "set-dev":setMode(el.getAttribute("data-dev"));break;
    case "sim-scan":simScan();break;
    case "demo-approve":go("verified");break;
    case "toggle-menu":S.menuOpen=!S.menuOpen;syncMenuDom();break;
    case "menu-account":S.menuOpen=false;toast("Account is outside this prototype");break;
    case "menu-logout":S.menuOpen=false;toast("Log out is outside this prototype");break;
    case "open-text":openDialog("text",el);break;
    case "open-why":openDialog("why",el);break;
    case "open-chat":openDialog("chat",el);break;
    case "close-dialog":closeDialog();break;
    case "send-link":{
      var digits=OHM.phoneDigits(S.phoneVal);
      if(!OHM.isUSPhone(digits)){S.phoneErr=true;S._focusDlg=false;render();}
      else{S.phoneErr=false;closeDialog();toast("Link sent to •••"+digits.slice(-4));}
      break;
    }
    case "remove-file":{var side=el.getAttribute("data-side");freeThumb(side);S[side]=null;S[side+"Err"]="";render();break;}
    case "sample-images":useSamples();break;
    case "submit-upload":if(S.front&&S.back){S.source="upload";go("processing");}break;
    case "shutter":shutter();break;
    case "flash":S.cam.flash=!S.cam.flash;render();break;
    case "close-camera":go("action");break;
    case "practice":toast("Practice account is a demo link in this prototype");break;
    case "platform":toast("The trading platform is outside this prototype");break;
    case "chip":S.amount=parseInt(el.getAttribute("data-amt"),10);S.custom="";S.amountErr=false;render();tickAddLabel();break;
    case "method":S.method=el.getAttribute("data-m");render();break;
    case "add-funds":
      if(!validAmt(S.amount)){S.amountErr=true;render();var badInput=document.getElementById("customAmt");if(badInput)badInput.focus();}
      else{S.amountErr=false;saveReturnFocus(el);S.sheet=true;S._focusSheet=false;render();}
      break;
    case "close-sheet":closeSheet();break;
    case "confirm-deposit":S.sheet=false;S._returnFocus=null;go("funded");break;
  }
}

/* ================= Events ================= */
document.addEventListener("click",function(e){
  if(Date.now()<suppressClickUntil&&closestEl(e.target,".scan-hold")){e.preventDefault();e.stopPropagation();return;}
  if(S.menuOpen&&!closestEl(e.target,".menu-sheet")&&!closestEl(e.target,".menu-btn")){
    S.menuOpen=false;
    if(!closestEl(e.target,"[data-act]")&&!closestEl(e.target,"[data-go]")){syncMenuDom();return;}
  }
  var actEl=closestEl(e.target,"[data-act]");if(actEl){handleAct(actEl.getAttribute("data-act"),actEl);return;}
  var goEl=closestEl(e.target,"[data-go]");if(goEl){go(goEl.getAttribute("data-go"));return;}
  var dz=closestEl(e.target,".dz");if(dz&&!S[dz.getAttribute("data-dz")])openBrowse(dz.getAttribute("data-dz"));
});
document.addEventListener("change",function(e){
  if(e.target&&e.target.id==="fileInput"){var f=e.target.files&&e.target.files[0];if(f)handleFile(pendingSide,f);e.target.value="";}
  if(e.target&&e.target.id==="realCam"&&S.view==="camera"){if(e.target.checked){render();startCamera();}else{stopStream();render();}}
});
document.addEventListener("input",function(e){
  if(!e.target)return;
  if(e.target.id==="customAmt"){
    S.custom=e.target.value;S.amount=parseAmt(S.custom);
    if(S.amountErr&&validAmt(S.amount)){S.amountErr=false;e.target.classList.remove("bad");e.target.removeAttribute("aria-invalid");e.target.removeAttribute("aria-describedby");var amtErrEl=document.getElementById("amtErr");if(amtErrEl)amtErrEl.remove();}
    var chips=document.querySelectorAll(".chipbtn");for(var i=0;i<chips.length;i++){chips[i].classList.remove("sel");chips[i].setAttribute("aria-pressed","false");}
    var label=validAmt(S.amount)?"Add "+fmtAmt(S.amount):"Add funds";
    var labels=document.querySelectorAll(".add-label");for(var j=0;j<labels.length;j++){labels[j].textContent=label;labels[j].classList.remove("tick");void labels[j].offsetWidth;labels[j].classList.add("tick");}
  }
  if(e.target.id==="phoneInput"){
    var pf=OHM.formatPhone(e.target.value);
    e.target.value=pf;S.phoneVal=pf;
    if(S.phoneErr){S.phoneErr=false;e.target.classList.remove("bad");e.target.removeAttribute("aria-invalid");e.target.removeAttribute("aria-describedby");var hint=document.getElementById("phoneHint");if(hint)hint.remove();}
  }
});
document.addEventListener("keydown",function(e){
  if(e.key==="Tab"&&(S.dialog||S.sheet)){trapTab(e);return;}
  if(e.key==="Escape"){if(S.dialog){closeDialog();}else if(S.sheet){closeSheet();}else if(S.menuOpen){S.menuOpen=false;syncMenuDom();}else if(S.view==="camera"){go("action");}return;}
  /* H toggles the prototype toolbar — but never while typing in a field */
  if((e.key==="h"||e.key==="H")&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
    var tag=e.target&&e.target.tagName;
    if(tag!=="INPUT"&&tag!=="TEXTAREA"&&tag!=="SELECT"&&!(e.target&&e.target.isContentEditable)){e.preventDefault();setToolbarHidden(!S.toolbarHidden);}
    return;
  }
  if(e.key==="Enter"||e.key===" "){var dz=closestEl(e.target,".dz");if(dz&&!S[dz.getAttribute("data-dz")]){e.preventDefault();openBrowse(dz.getAttribute("data-dz"));}}
});
document.addEventListener("dragover",function(e){if(e.dataTransfer)e.preventDefault();var dz=closestEl(e.target,".dz");if(dz)dz.classList.add("drag");});
document.addEventListener("dragleave",function(e){var dz=closestEl(e.target,".dz");if(dz)dz.classList.remove("drag");});
document.addEventListener("drop",function(e){if(e.dataTransfer)e.preventDefault();var dz=closestEl(e.target,".dz");if(dz){dz.classList.remove("drag");var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(f)handleFile(dz.getAttribute("data-dz"),f);}});

/* Auto-detect: live on resize / orientation / pointer change */
window.addEventListener("resize",function(){
  syncChrome();
  if(resizeTimer)clearTimeout(resizeTimer);
  resizeTimer=setTimeout(applyAutoDetection,120);
});
window.addEventListener("orientationchange",function(){setTimeout(applyAutoDetection,180);});
try{
  var mqCoarse=window.matchMedia("(pointer: coarse)");
  var mqWidth=window.matchMedia("(max-width: 859px)");
  function onMq(){applyAutoDetection();}
  if(mqCoarse.addEventListener){mqCoarse.addEventListener("change",onMq);mqWidth.addEventListener("change",onMq);}
  else if(mqCoarse.addListener){mqCoarse.addListener(onMq);mqWidth.addListener(onMq);}
}catch(e){}


/* ================= ID card tilt/glare + press-and-hold scan =================
   Phone-first: the card tilts under a dragging finger (touch-action:pan-y
   keeps vertical scroll), Scan fills while held (touch-action:none, no iOS
   callout/selection), release early springs back and cancels, a plain tap
   still opens the camera, completing the hold runs brackets -> scan line
   -> badge -> camera. Haptics on Android; iOS ignores vibrate safely.
   Reduced motion / data saver: no tilt, tap goes straight to camera. */
var suppressClickUntil=0, holdTimer=null, holdBtn=null, holdDone=false, holdStart=0;
var HOLD_MS=600, TAP_MS=320;
function saveDataOn(){try{return !!(navigator.connection&&navigator.connection.saveData);}catch(e){return false;}}
function reducedMotion(){
  if(saveDataOn())return true;
  try{return window.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(e){return false;}
}
function buzz(pattern){try{if(navigator.vibrate)navigator.vibrate(pattern);}catch(e){}}
function tickAddLabel(){
  var labels=document.querySelectorAll(".add-label");
  for(var i=0;i<labels.length;i++){labels[i].classList.remove("tick");void labels[i].offsetWidth;labels[i].classList.add("tick");}
}
/* Tilt coalesced through rAF so a fast finger drag stays at 60fps */
var tiltRaf=0, tiltPending=null;
function cardTilt(e,card,pressing){
  tiltPending={x:e.clientX,y:e.clientY,card:card,pressing:pressing};
  if(tiltRaf)return;
  tiltRaf=requestAnimationFrame(function(){
    tiltRaf=0;var t=tiltPending;tiltPending=null;if(!t||!document.contains(t.card))return;
    var r=t.card.getBoundingClientRect();if(!r.width)return;
    var px=Math.max(0,Math.min(1,(t.x-r.left)/r.width));
    var py=Math.max(0,Math.min(1,(t.y-r.top)/r.height));
    t.card.style.setProperty("--gx",(px*100)+"%");
    t.card.style.setProperty("--gy",(py*100)+"%");
    t.card.style.transform="perspective(900px) rotateX("+((0.5-py)*11).toFixed(2)+"deg) rotateY("+((px-0.5)*13).toFixed(2)+"deg)"+(t.pressing?" scale(.985)":"");
  });
}
function clearTilt(card){
  if(!card)return;
  card.classList.remove("tilting","pressing");
  card.style.transform="";
}
document.addEventListener("pointermove",function(e){
  if(reducedMotion())return;
  var card=closestEl(e.target,".idcard-flat");if(!card)return;
  /* Touch: tilt only while the finger is down on the card (drag).
     Mouse/pen: hover tilt as before. */
  if(e.pointerType==="touch"&&!card.classList.contains("pressing"))return;
  card.classList.add("tilting");cardTilt(e,card,card.classList.contains("pressing"));
});
document.addEventListener("pointerout",function(e){
  var card=closestEl(e.target,".idcard-flat");if(!card)return;
  if(e.relatedTarget&&card.contains(e.relatedTarget))return;
  if(e.pointerType!=="touch")clearTilt(card);
});
function completeHold(btn){
  holdDone=true;holdTimer=null;suppressClickUntil=Date.now()+2500;
  btn.classList.remove("holding");btn.classList.add("hold-done");
  buzz([15,40,25]);
  var card=document.getElementById("idCard");
  if(reducedMotion()||!card){go("camera");return;}
  clearTilt(card);
  card.classList.add("scanning");
  /* later(): navigating away (e.g. Upload) cancels the sequence */
  later(function(){go("camera");},1350);
}
function endHold(cancelled){
  if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}
  if(holdBtn&&!holdDone){
    holdBtn.classList.remove("holding");
    /* Released before the fill completed: the click still opens the camera, so slow taps work. Only a cancelled pointer (scroll, drag-off) is swallowed. */
    if(cancelled)suppressClickUntil=Date.now()+700;
  }
  holdBtn=null;
}
document.addEventListener("pointerdown",function(e){
  var card=closestEl(e.target,".idcard-flat");
  if(card&&!reducedMotion()){card.classList.add("pressing","tilting");cardTilt(e,card,true);}
  var btn=closestEl(e.target,".scan-hold");if(!btn)return;
  if(reducedMotion())return; /* tap goes straight to camera via click */
  if(e.pointerType==="mouse"&&e.button!==0)return;
  holdBtn=btn;holdDone=false;holdStart=Date.now();
  btn.classList.add("holding");
  buzz(10);
  if(holdTimer)clearTimeout(holdTimer);
  holdTimer=setTimeout(function(){if(holdBtn===btn)completeHold(btn);},HOLD_MS);
});
document.addEventListener("pointerup",function(){
  endHold(false);
  clearTilt(document.getElementById("idCard"));
});
document.addEventListener("pointercancel",function(){
  endHold(true);
  clearTilt(document.getElementById("idCard"));
});
document.addEventListener("pointerleave",function(e){
  var btn=closestEl(e.target,".scan-hold");
  if(btn&&holdBtn===btn&&!(e.relatedTarget&&btn.contains(e.relatedTarget)))endHold(true);
  var card=closestEl(e.target,".idcard-flat");
  if(card&&e.pointerType!=="touch"&&!(e.relatedTarget&&card.contains(e.relatedTarget)))clearTilt(card);
},true);
/* Long-press must never pop the iOS callout / Android context menu here */
document.addEventListener("contextmenu",function(e){
  if(closestEl(e.target,".scan-hold")||closestEl(e.target,".idcard-flat"))e.preventDefault();
});

/* ================= Bottom sheet: swipe down to dismiss =================
   Drag starts only on the grab handle, so buttons/scroll/focus trap are
   untouched. Past 80px (or a flick) dismisses; otherwise springs back. */
var sheetDrag=null;
document.addEventListener("pointerdown",function(e){
  var grab=closestEl(e.target,".grab-wrap");if(!grab)return;
  var sheet=grab.closest(".sheet");if(!sheet)return;
  sheetDrag={sheet:sheet,startY:e.clientY,lastY:e.clientY,lastT:Date.now(),vel:0,dy:0,id:e.pointerId};
  sheet.classList.add("dragging");
  try{grab.setPointerCapture(e.pointerId);}catch(err){}
});
document.addEventListener("pointermove",function(e){
  if(!sheetDrag||e.pointerId!==sheetDrag.id)return;
  var now=Date.now(),dy=Math.max(0,e.clientY-sheetDrag.startY);
  if(now>sheetDrag.lastT)sheetDrag.vel=(e.clientY-sheetDrag.lastY)/(now-sheetDrag.lastT);
  sheetDrag.lastY=e.clientY;sheetDrag.lastT=now;sheetDrag.dy=dy;
  sheetDrag.sheet.style.transform="translateY("+dy+"px)";
});
function endSheetDrag(){
  if(!sheetDrag)return;
  var d=sheetDrag;sheetDrag=null;
  d.sheet.classList.remove("dragging");
  if(d.dy>80||(d.dy>36&&d.vel>0.55)){
    /* Dismiss from where the finger left it — no jump back to zero */
    var overlay=d.sheet.closest(".overlay");
    S.sheet=false;S._focusSheet=false;
    d.sheet.style.transition="transform .2s ease-in";
    d.sheet.style.transform="translateY(110%)";
    d.sheet.style.pointerEvents="none";
    if(overlay)overlay.classList.add("exiting");
    setTimeout(function(){render();restoreFocus();},200);
  }else{
    d.sheet.style.transition="transform .38s cubic-bezier(.34,1.4,.64,1)";
    d.sheet.style.transform="translateY(0)";
    setTimeout(function(){if(document.contains(d.sheet)){d.sheet.style.transition="";d.sheet.style.transform="";}},400);
  }
}
document.addEventListener("pointerup",endSheetDrag);
document.addEventListener("pointercancel",endSheetDrag);

/* ================= Init ================= */
S.detected=detectDevice(); S.dev=S.detected;
if(saveDataOn())document.body.classList.add("save-data");
render();
/* Arriving from the QR code on a phone: go straight to the scanner (real camera needs https or localhost). */
if(location.hash==="#scan"&&S.dev==="mobile"){var rc=document.getElementById("realCam");if(rc)rc.checked=true;go("camera");}
