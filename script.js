"use strict";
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
  amount:500, custom:"", method:"ach",
  sheet:false, dialog:null,
  phoneVal:"", phoneErr:false, toastMsg:"",
  stream:null, _focusSheet:false, _focusDlg:false
};
var timers=[], toastTimer=null, pendingSide="front", resizeTimer=null;
var METHODS={
  ach:{name:"Bank transfer (ACH)",sub:"No fee · 1–3 business days",short:"bank transfer",arrives:"1–3 business days",fee:"No fee"},
  wire:{name:"Wire transfer",sub:"Same day · bank fees may apply",short:"wire transfer",arrives:"Same day",fee:"Bank fees may apply"},
  card:{name:"Debit card",sub:"Instant · card limits apply",short:"debit card",arrives:"Instant",fee:"Card limits apply"}
};
var CRUMB={action:"12 · Action required",upload:"12 · Upload photos",camera:"12 · Scan ID",processing:"12 · Checking ID",failed:"12 · Scan didn't go through",review:"13 · Under review",verified:"14 · Ready to fund",funded:"Funded"};
var STEP_LABELS=["Application","Verify ID","Review","Fund & trade"];

/* ================= Helpers ================= */
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function closestEl(node,sel){var el=node;while(el&&el.nodeType!==1)el=el.parentNode;if(!el||!el.closest)return null;return el.closest(sel);}
function later(fn,ms){var id=setTimeout(fn,ms);timers.push(id);return id;}
function clearTimers(){for(var i=0;i<timers.length;i++)clearTimeout(timers[i]);timers=[];}
function failSimOn(){var c=document.getElementById("failSim");return !!(c&&c.checked);}
function realCamOn(){var c=document.getElementById("realCam");return !!(c&&c.checked);}
function fmtAmt(n){if(n==null||isNaN(n))return "";return "$"+Number(n).toLocaleString("en-US",{maximumFractionDigits:2});}
function parseAmt(v){var clean=String(v).replace(/[^0-9.]/g,"");if(!clean)return null;var n=parseFloat(clean);return isNaN(n)?null:n;}
function curStep(){if(S.view==="review")return 2;if(S.view==="verified"||S.view==="funded")return 3;return 1;}
function toast(msg){S.toastMsg=msg;render();if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(function(){S.toastMsg="";render();},2400);}
function stopStream(){if(S.stream){try{S.stream.getTracks().forEach(function(t){t.stop();});}catch(e){}S.stream=null;}}
function iconCheck(){return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
function iconLock(){return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 118 0v3" stroke="currentColor" stroke-width="2"/></svg>';}

/* ================= Navigation & mode ================= */
function go(view){
  if(S.view==="camera"&&view!=="camera")stopStream();
  clearTimers(); S.view=view; S.sheet=false; S.dialog=null; S._focusSheet=false; S._focusDlg=false;
  if(view==="processing")S.procStep=0;
  if(view==="camera")S.cam={side:"front",locked:false,flash:false};
  render();
  if(view==="processing")runProcessing();
  if(view==="camera")startCamera();
  try{window.scrollTo({top:0,behavior:"instant"});}catch(e){window.scrollTo(0,0);}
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
function restart(){
  stopStream();clearTimers();if(toastTimer){clearTimeout(toastTimer);toastTimer=null;}
  S.view="action";S.fails=0;S.front=null;S.back=null;S.frontErr="";S.backErr="";S.source=null;S.procStep=0;
  S.cam={side:"front",locked:false,flash:false};S.amount=500;S.custom="";S.method="ach";S.sheet=false;S.dialog=null;
  S.phoneVal="";S.phoneErr=false;S.toastMsg="";render();
  try{window.scrollTo({top:0,behavior:"smooth"});}catch(e){}
}

/* ================= Processing ================= */
function runProcessing(){
  later(function(){S.procStep=1;render();},900);
  later(function(){S.procStep=2;render();},1800);
  later(function(){S.procStep=3;render();},2700);
  later(function(){
    var isScan=(S.source==="scan"||S.source==="desktop-scan");
    if(isScan&&failSimOn()&&S.fails<2){S.fails++;go("failed");}else go("review");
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
  if(isPdf){S[side]={name:name,thumb:null,pdf:true};render();return;}
  try{
    var reader=new FileReader();
    reader.onload=function(){S[side]={name:name,thumb:String(reader.result),pdf:false};render();};
    reader.onerror=function(){S[side+"Err"]="We couldn't read that file. Try another photo.";render();};
    reader.readAsDataURL(file);
  }catch(e){S[side+"Err"]="We couldn't read that file. Try another photo.";render();}
}
function sampleID(label,sub){
  var c=document.createElement("canvas");c.width=480;c.height=300;var x=c.getContext("2d");
  var g=x.createLinearGradient(0,0,480,300);g.addColorStop(0,"#DCE9F5");g.addColorStop(1,"#F4F8FC");
  x.fillStyle=g;x.fillRect(0,0,480,300);x.fillStyle="#0B1526";x.fillRect(0,0,480,52);
  x.fillStyle="#FFFFFF";x.font="700 19px Arial";x.fillText("SAMPLE ID — "+label,22,34);
  x.fillStyle="#B9CCDF";x.fillRect(22,76,104,132);x.fillStyle="#7E97AF";x.font="52px Arial";x.fillText("☺",48,162);
  x.fillStyle="#0B1526";x.font="700 26px Arial";x.fillText("ALEX SAMPLE",150,116);
  x.fillStyle="#64748B";x.font="17px Arial";x.fillText(sub,150,148);x.fillText("Demo image generated in your browser",150,178);
  x.fillStyle="#A9BFD6";x.fillRect(150,216,280,12);x.fillRect(150,242,210,12);x.fillStyle="#E9C46A";x.fillRect(398,226,52,38);
  return c.toDataURL("image/png");
}
function useSamples(){
  S.front={name:"sample-id-front.png",thumb:sampleID("FRONT","Driver licence · Front"),pdf:false};
  S.back={name:"sample-id-back.png",thumb:sampleID("BACK","Driver licence · Back"),pdf:false};
  S.frontErr="";S.backErr="";toast("Sample images added");
}

"use strict";
/* ================= Trackers ================= */
function trackerDesk(){
  var cur=curStep(),allDone=(S.view==="funded"),subs=["Submitted","","",""],html='<div class="tracker" role="list" aria-label="Application progress">';
  for(var i=0;i<4;i++){
    var done=allDone||i<cur,isCur=!allDone&&i===cur,cls=done?"done":(isCur?"cur":""),inner=done?"✓":String(i+1),sub=subs[i];
    if(!done&&isCur)sub="In progress"; if(done&&i>0)sub="Complete";
    html+='<div class="tstep '+cls+'" role="listitem"><div class="tcircle" aria-hidden="true">'+inner+'</div><div class="tlabel">'+STEP_LABELS[i]+'</div>'+(sub?'<div class="tsub">'+sub+'</div>':'<div class="tsub">&nbsp;</div>')+'</div>';
    if(i<3)html+='<div class="tline'+(i<cur||allDone?" done":"")+'"></div>';
  }
  return html+'</div>';
}
function trackerMob(){
  var cur=curStep(),allDone=(S.view==="funded"),html='<div class="mtracker"><div class="msegs" aria-hidden="true">';
  for(var i=0;i<4;i++)html+='<div class="mseg'+((allDone||i<=cur)?" on":"")+'"></div>';
  html+='</div><p class="mstep">Step '+(cur+1)+' of 4 · <strong>'+STEP_LABELS[cur]+'</strong></p></div>';
  return html;
}
/* ================= Shared bits ================= */
function failBanner(){
  if(S.fails<2)return "";
  return '<div class="banner banner-red" role="alert" style="margin-bottom:14px"><span aria-hidden="true">⚠</span><span><strong>Scanning didn\'t work twice,</strong> so we\'ve made photo upload the recommended option below. It works just as well — and support can help if you get stuck.</span></div>';
}
function trustLine(){
  return '<p class="trustline"><span style="display:inline-flex;color:var(--muted)" aria-hidden="true">'+iconLock()+'</span><span>Encrypted in transit and at rest.</span><button type="button" class="btn-t" data-act="open-why" style="min-height:32px;padding:4px 6px;font-size:13.5px">Why we ask for this</button></p>';
}
function stuckCard(){
  return '<section class="card sidecard" style="padding:20px"><h3>Stuck?</h3><p class="muted small">No working camera, or an ID we can\'t read? You can upload photos instead — or talk to a person and we\'ll walk you through it.</p><button type="button" class="btn-t" data-act="open-chat" style="padding-left:0">Chat with support →</button></section>';
}
function lockedCard(){
  return '<section class="card locked" style="padding:20px" aria-disabled="true"><h3 style="display:flex;gap:7px;align-items:center"><span style="display:inline-flex" aria-hidden="true">'+iconLock()+'</span>Up next: fund your account</h3><p class="muted small" style="margin-top:6px">Once your ID is verified, you\'ll be able to add funds and start trading.</p></section>';
}
function tileIcon(kind){
  if(kind==="id")return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2.5" stroke="#0B8A5F" stroke-width="1.8"/><circle cx="8" cy="11" r="2.2" stroke="#0B8A5F" stroke-width="1.8"/><path d="M5.5 16.5c.6-1.4 1.5-2 2.5-2s1.9.6 2.5 2" stroke="#0B8A5F" stroke-width="1.8" stroke-linecap="round"/><path d="M14.5 10h4M14.5 13.5h4" stroke="#0B8A5F" stroke-width="1.8" stroke-linecap="round"/></svg>';
  if(kind==="sun")return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" stroke="#0B8A5F" stroke-width="1.8"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19" stroke="#0B8A5F" stroke-width="1.8" stroke-linecap="round"/></svg>';
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="#0B8A5F" stroke-width="1.8"/><path d="M12 7v5l3.5 2" stroke="#0B8A5F" stroke-width="1.8" stroke-linecap="round"/></svg>';
}
function tiles(){
  return '<div class="tiles"><div class="tile">'+tileIcon("id")+'<div><strong>A valid photo ID</strong><span>Driver licence, passport or state ID.</span></div></div><div class="tile">'+tileIcon("sun")+'<div><strong>Good light</strong><span>Bright, even light — no glare or shadows.</span></div></div><div class="tile">'+tileIcon("clock")+'<div><strong>A few minutes</strong><span>Your progress saves as you go.</span></div></div></div>';
}

/* ================= View: Action (12) ================= */
function vAction(){
  var recUpload=S.fails>=2;
  if(S.dev==="mobile"){
    return '<div class="fadein">'+trackerMob()+'<div>'+failBanner()
      +'<section class="card" style="padding:22px 20px"><span class="pill pill-amber"><i></i>Action needed</span>'
      +'<h2 style="font-size:25px;margin-top:12px">Scan your ID</h2>'
      +'<p class="muted" style="margin-top:8px;font-size:15px">US law requires us to confirm who you are before you can trade. Your details stay encrypted and are only used for verification.</p>'
      +'<div class="idillus" aria-hidden="true"><div class="band">DRIVER LICENCE</div><div class="photo"><svg width="28" height="28" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="9" r="3.5" fill="#7E97AF"/><path d="M5 19c1.2-3 3.8-4.5 7-4.5s5.8 1.5 7 4.5" fill="#7E97AF"/></svg></div><div class="ln" style="top:52px;width:120px"></div><div class="ln" style="top:74px;width:88px"></div><div class="ln" style="top:96px;width:104px"></div><div class="chip"></div></div>'
      +'<ul class="checklist" style="margin-top:12px"><li><span class="ck">'+iconCheck()+'</span><span>A valid photo ID — licence, passport or state ID</span></li><li><span class="ck">'+iconCheck()+'</span><span>Good light, no glare</span></li><li><span class="ck">'+iconCheck()+'</span><span>A few minutes — your progress saves</span></li></ul></section>'
      +trustLine()+'<div style="margin-top:12px">'+stuckCard()+'</div></div></div>';
  }
  var scanCard='<section class="opt'+(recUpload?"":" rec")+'">'+(recUpload?"":'<span class="tag">Recommended · Fastest</span>')
    +'<h3>Scan your ID with your phone</h3><p class="muted small">Point your phone camera at the code. We\'ll guide you through photographing the front and back of your ID.</p>'
    +'<div class="qrwrap"><canvas id="qr" width="148" height="148" role="img" aria-label="QR code to open ID scanning on your phone"></canvas></div>'
    +'<p class="small" style="text-align:center;color:var(--muted)">This page updates on its own when you\'re done</p>'
    +'<div class="optlinks"><button type="button" class="btn-t" data-act="open-text">Text me a link instead</button><button type="button" class="btn-t" data-act="sim-scan">Simulate phone scan →</button></div></section>';
  var upCard='<section class="opt'+(recUpload?" rec":"")+'">'+(recUpload?'<span class="tag">Recommended</span>':"")
    +'<h3>Upload photos from this computer</h3><p class="muted small">Already have clear photos of your ID on this computer? Upload the front and back — JPG, PNG or PDF, up to 10 MB each.</p>'
    +'<div style="margin-top:16px"><button type="button" class="btn '+(recUpload?"btn-p":"btn-s")+'" data-go="upload">Upload photos</button></div>'
    +'<p class="small muted" style="margin-top:14px">No phone camera handy? This works just as well.</p></section>';
  return '<div class="fadein">'+trackerDesk()
    +'<div class="welcome"><h1>Welcome, Alex</h1><p>Your application is in. One step left before you can fund and trade.</p></div>'
    +'<div class="layout"><div>'+failBanner()
    +'<section class="card"><span class="pill pill-amber"><i></i>Action needed</span><h2 style="font-size:26px;margin-top:12px">Verify your identity</h2><p class="muted" style="margin-top:8px;max-width:56ch">US law requires us to confirm who you are before you can trade. Your details stay encrypted and are only used for verification.</p><div class="optgrid">'+scanCard+upCard+'</div></section>'
    +tiles()+trustLine()+'</div><aside class="stack">'+stuckCard()+lockedCard()+'</aside></div></div>';
}

/* ================= View: Upload ================= */
function dzHTML(side,title){
  var f=S[side],err=S[side+"Err"],cls="dz"+(f?" ok":"")+(err?" err":""),inner="";
  if(f){
    var thumb=f.pdf?'<span class="pdfic" aria-hidden="true"><svg width="36" height="36" viewBox="0 0 24 24" fill="none"><path d="M7 2h7l5 5v15H7z" stroke="currentColor" stroke-width="1.6"/><path d="M14 2v5h5" stroke="currentColor" stroke-width="1.6"/></svg></span>':'<img src="'+f.thumb+'" alt="" />';
    inner='<div class="dzfile">'+thumb+'<div><div class="fname">'+esc(f.name)+'</div><div class="oklab">✓ '+title+' added</div></div><button type="button" class="dzremove" data-act="remove-file" data-side="'+side+'" aria-label="Remove '+title.toLowerCase()+' file">✕</button></div>';
  }else{
    inner='<div class="dzicon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M12 16V4m0 0L7 9m5-5l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div><h3>'+title+'</h3><p class="muted small">Drag a photo here, or press Enter to browse</p><p class="muted small">JPG, PNG or PDF · max 10 MB</p>';
  }
  if(err)inner+='<p class="dzerr" role="alert">'+esc(err)+'</p>';
  return '<div class="'+cls+'" tabindex="0" role="button" data-dz="'+side+'" aria-label="Upload '+title.toLowerCase()+'">'+inner+'</div>';
}
function submitBtnHTML(){var ready=!!(S.front&&S.back);return '<button type="button" class="btn btn-p btn-block" data-act="submit-upload"'+(ready?"":" disabled")+'>Submit for review</button>';}
function vUpload(){
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<button type="button" class="btn-t backlink" data-go="action" style="padding-left:0">← Back</button>'
    +'<section class="card" style="margin-top:4px"><h2 style="font-size:'+(S.dev==="mobile"?"23px":"26px")+'">Upload photos of your ID</h2><p class="muted" style="margin-top:8px">Clear, straight-on photos work best — all four corners visible, no glare. We\'ll check them as soon as you submit.</p>'
    +dzHTML("front","Front of ID")+dzHTML("back","Back of ID")
    +'<div style="margin-top:12px"><button type="button" class="btn-t" data-act="sample-images" style="padding-left:0">Use sample images (demo)</button></div>'
    +(S.dev==="desktop"?'<div style="margin-top:10px">'+submitBtnHTML()+'</div>':"")+'</section></div>';
}

/* ================= View: Camera ================= */
function vCamera(){
  var front=S.cam.side==="front",stepLabel=front?"Step 1 of 2 · Front":"Step 2 of 2 · Back";
  var bg=realCamOn()?'<video id="camVideo" autoplay playsinline muted aria-hidden="true"></video>':'<div class="camsim" aria-hidden="true"></div>';
  return '<div class="cam" role="dialog" aria-label="ID scanner">'+bg+(S.cam.flash?'<div class="camflash"></div>':"")
    +'<div class="camtop"><button type="button" class="cambtn" data-act="close-camera" aria-label="Close scanner">✕</button><span class="camstep">'+stepLabel+'</span><button type="button" class="cambtn'+(S.cam.flash?" on":"")+'" data-act="flash" aria-label="Toggle flash" aria-pressed="'+S.cam.flash+'">⚡</button></div>'
    +'<div class="cammid"><div class="camframe'+(S.cam.locked?" got":"")+'" aria-hidden="true">'+(S.cam.locked?"":'<div class="scanline"></div>')+'</div><p class="camhint">'+(S.cam.locked?"Hold still… got it":"Fit the "+(front?"front":"back")+" of your ID inside the frame")+'</p></div>'
    +'<div class="cambot"><button type="button" class="shutter" data-act="shutter" aria-label="Take photo of '+(front?"front":"back")+' of ID"></button><button type="button" class="btn-t" data-go="upload">Upload a photo instead</button></div></div>';
}

/* ================= View: Processing ================= */
function vProcessing(){
  var steps=["Checking image quality","Reading your ID","Matching your application details"],lis="";
  for(var i=0;i<3;i++){
    var st=i<S.procStep?"done":(i===S.procStep?"doing":"");
    var ic=i<S.procStep?'<span class="ckdone">✓</span>':(i===S.procStep?'<span class="mini" aria-hidden="true"></span>':'<span class="cdot2" aria-hidden="true"></span>');
    lis+='<li class="'+st+'"><span class="st-ic">'+ic+'</span><span>'+steps[i]+'</span></li>';
  }
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())+'<section class="card procwrap"><div class="spinner" aria-hidden="true"></div><h2 style="font-size:24px">Checking your ID</h2><p class="muted" style="margin-top:6px">This usually takes a few seconds.</p><ul class="psteps">'+lis+'</ul></section></div>';
}

/* ================= View: Failed ================= */
function vFailed(){
  var second=S.fails>=2;
  var retryBtn=S.dev==="mobile"?'<button type="button" class="btn '+(second?"btn-s":"btn-p")+'" data-go="camera">Try scanning again</button>':'<button type="button" class="btn '+(second?"btn-s":"btn-p")+'" data-act="sim-scan">Try scanning again</button>';
  var upBtn='<button type="button" class="btn '+(second?"btn-p":"btn-s")+'" data-go="upload">Upload a photo instead</button>';
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card" style="max-width:640px;margin:8px auto 0"><span class="pill pill-red"><i></i>Scan didn\'t go through</span><h2 style="font-size:25px;margin-top:12px">'+(second?"Let's try a photo upload":"We couldn't read your ID")+'</h2><p class="muted" style="margin-top:8px">'+(second?"Scanning isn't working on this ID, so let's switch. A photo upload goes through the same checks — nothing is lost.":"That can happen with glare or a blurry shot. A couple of quick fixes usually sort it:")+'</p>'
    +'<ul class="checklist" style="margin-top:10px"><li><span class="ck">1</span><span>Put your ID on a dark, flat surface</span></li><li><span class="ck">2</span><span>Keep it out of direct light to avoid glare</span></li><li><span class="ck">3</span><span>Make sure all four corners are inside the frame</span></li></ul>'
    +'<div class="btnrow">'+(second?upBtn+retryBtn:retryBtn+upBtn)+'</div>'+(second?'<div><button type="button" class="btn-t" data-act="open-chat" style="padding-left:0">Chat with support</button></div>':"")+'</section></div>';
}

/* ================= View: Review (13) ================= */
function vReview(){
  var received=(S.source==="upload"&&S.front&&S.back)?"✓ ID received: "+esc(S.front.name)+", "+esc(S.back.name):"✓ ID received from your phone scan";
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card" style="max-width:680px;margin:8px auto 0"><span class="pill pill-blue"><i></i>Under review</span><h2 style="font-size:25px;margin-top:12px">Thanks, Alex. We\'re checking your ID</h2><p class="muted" style="margin-top:8px">We\'ll email you as soon as you\'re approved. You can close this page in the meantime.</p><div class="banner banner-green" style="margin-top:16px"><span>'+received+'</span></div><h3 style="font-size:16.5px;margin-top:22px">While you wait</h3><ul class="checklist"><li><span class="ck">'+iconCheck()+'</span><span>Explore the practice account with virtual funds</span></li><li><span class="ck">'+iconCheck()+'</span><span>Build a watchlist of the instruments you want to follow</span></li><li><span class="ck">'+iconCheck()+'</span><span>Read the getting-started guide to your first trade</span></li></ul><div class="btnrow"><button type="button" class="btn btn-s" data-act="practice">Open practice account</button><button type="button" class="btn btn-p" data-go="verified">Simulate approval (demo) →</button></div></section></div>';
}

/* ================= View: Verified (14) ================= */
function addBtnHTML(){var label=S.amount!=null&&S.amount>0?"Add "+fmtAmt(S.amount):"Add funds";return '<button type="button" class="btn btn-p btn-block" data-act="add-funds"><span class="add-label">'+label+'</span></button>';}
function vVerified(){
  var chips=[100,500,1000,5000].map(function(v){var sel=S.custom===""&&S.amount===v;return '<button type="button" class="chipbtn'+(sel?" sel":"")+'" data-act="chip" data-amt="'+v+'" aria-pressed="'+sel+'">'+fmtAmt(v)+'</button>';}).join("");
  var methods=Object.keys(METHODS).map(function(k){var m=METHODS[k],sel=S.method===k;return '<button type="button" class="method'+(sel?" sel":"")+'" role="radio" aria-checked="'+sel+'" data-act="method" data-m="'+k+'"><span class="radio" aria-hidden="true"></span><span><strong>'+m.name+'</strong><span>'+m.sub+'</span></span></button>';}).join("");
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card" style="max-width:680px;margin:8px auto 0"><span class="pill pill-green"><i></i>Verified</span><h2 style="font-size:25px;margin-top:12px">You\'re approved, Alex. Add funds to start trading.</h2><h3 style="font-size:16px;margin-top:22px">How much do you want to add?</h3><div class="chips">'+chips+'</div><label class="small muted" for="customAmt" style="display:block;margin-top:16px;font-weight:600">Other amount (USD)</label><input class="amtinput" id="customAmt" type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 250" value="'+esc(S.custom)+'" /><h3 style="font-size:16px;margin-top:22px">Payment method</h3><div class="methods" role="radiogroup" aria-label="Payment method">'+methods+'</div><p class="small muted" style="margin-top:12px">Fees and timings shown here are placeholders for this prototype.</p>'+(S.dev==="desktop"?'<div style="margin-top:18px">'+addBtnHTML()+'</div>':"")+'</section></div>';
}

/* ================= View: Funded ================= */
function vFunded(){
  var m=METHODS[S.method];
  return '<div class="fadein">'+(S.dev==="desktop"?trackerDesk():trackerMob())
    +'<section class="card center-col" style="max-width:640px;margin:8px auto 0;padding:36px 26px"><div class="success-ic" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5 5L20 6.5" stroke="#0B8A5F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2 style="font-size:26px;margin-top:16px">You\'re ready to trade</h2><p class="muted" style="margin-top:10px;max-width:44ch;margin-left:auto;margin-right:auto">'+fmtAmt(S.amount)+' is on its way via '+m.short+'. We\'ll notify you when it arrives.</p><div class="btnrow center"><button type="button" class="btn btn-p" data-act="platform">Open the trading platform</button><button type="button" class="btn btn-s" data-act="restart">Restart prototype</button></div></section></div>';
}
function viewHTML(){
  switch(S.view){case "upload":return vUpload();case "processing":return vProcessing();case "failed":return vFailed();case "review":return vReview();case "verified":return vVerified();case "funded":return vFunded();case "camera":return trackerMob();default:return vAction();}
}
function footerHTML(){
  if(S.view==="action"){
    if(S.fails>=2)return '<button type="button" class="btn btn-p btn-block" data-go="upload">Upload a photo instead</button><button type="button" class="btn-t btn-block" data-go="camera" style="justify-content:center">Try scanning again</button>';
    return '<button type="button" class="btn btn-p btn-block" data-go="camera">Scan my ID now</button><button type="button" class="btn-t btn-block" data-go="upload" style="justify-content:center">Upload a photo instead</button>';
  }
  if(S.view==="upload")return submitBtnHTML();
  if(S.view==="verified")return addBtnHTML();
  return "";
}

"use strict";
/* ================= Overlays ================= */
function confirmInner(){
  var m=METHODS[S.method];
  return '<h3 style="font-size:21px">Confirm deposit</h3><div class="confirm-amt">'+fmtAmt(S.amount)+'</div><dl class="dlist"><div class="row"><dt>Method</dt><dd>'+m.name+'</dd></div><div class="row"><dt>Arrives</dt><dd>'+m.arrives+'</dd></div><div class="row"><dt>Fee</dt><dd>'+m.fee+'</dd></div><div class="row"><dt>To</dt><dd>OANDA live account</dd></div></dl><div style="margin-top:20px;display:flex;flex-direction:column;gap:4px"><button type="button" class="btn btn-p btn-block" data-act="confirm-deposit">Confirm deposit</button><button type="button" class="btn-t btn-block" data-act="close-sheet" style="justify-content:center">Cancel</button></div>';
}
function dialogInner(){
  if(S.dialog==="text"){
    return '<h3>Text me a link</h3><p class="muted">We\'ll text a secure link that opens the ID scanner on your phone.</p><label class="small" for="phoneInput" style="display:block;margin-top:14px;font-weight:600">Mobile number (US)</label><input class="amtinput'+(S.phoneErr?" bad":"")+'" id="phoneInput" type="tel" autocomplete="tel" placeholder="(555) 123-4567" value="'+esc(S.phoneVal)+'" />'+(S.phoneErr?'<p class="small" id="phoneHint" style="color:var(--red);font-weight:600;margin-top:6px">Enter a valid 10-digit US number.</p>':"")+'<div class="btnrow"><button type="button" class="btn btn-p" data-act="send-link">Send link</button><button type="button" class="btn btn-s" data-act="close-dialog">Cancel</button></div>';
  }
  if(S.dialog==="why"){
    return '<h3>Why we ask for this</h3><p>US law (the Customer Identification Program rules) requires brokers like OANDA to verify the identity of every customer before they can trade. Checking your photo ID confirms you are who you say you are, and helps prevent fraud and money laundering.</p><p style="margin-top:10px">Your ID images are encrypted in transit and at rest, are only used for verification, and are never sold.</p><p class="legal-note">Draft wording — confirm with legal before use.</p><div class="btnrow"><button type="button" class="btn btn-p" data-act="close-dialog">Got it</button></div>';
  }
  return '<h3>Chat with support</h3><p class="muted">Live chat would open here. In this prototype it\'s a placeholder — but in the real product, a support agent can help you finish verifying, including alternatives if you have no photo ID.</p><div class="btnrow"><button type="button" class="btn btn-p" data-act="close-dialog">Close</button></div>';
}
function overlaysHTML(){
  var html="";
  if(S.sheet){
    if(S.dev==="mobile"){
      html+='<div class="overlay"><div class="scrim" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Confirm deposit"><div class="grab" aria-hidden="true"></div>'+confirmInner()+'</div></div>';
    }else{
      html+='<div class="overlay"><div class="scrim" data-act="close-sheet"></div><div class="modal-wrap"><div class="modalcard" role="dialog" aria-modal="true" aria-label="Confirm deposit">'+confirmInner()+'</div></div></div>';
    }
  }
  if(S.dialog){
    html+='<div class="overlay"><div class="scrim" data-act="close-dialog"></div><div class="modal-wrap"><div class="modalcard dlg" role="dialog" aria-modal="true">'+dialogInner()+'</div></div></div>';
  }
  if(S.toastMsg)html+='<div class="toast" role="status" aria-live="polite">'+esc(S.toastMsg)+'</div>';
  return html;
}

/* ================= Native shells ================= */
function deskShell(){
  return '<div class="shell-desktop"><header class="app-nav"><div class="app-nav-in"><span class="wordmark">OAN<span class="dg">D</span>A</span><div class="app-nav-right"><button type="button" class="btn-t" data-act="open-chat">Need help? Chat with us</button><span class="avatar" aria-label="Account: Alex">A</span></div></div></header><div class="app-main">'+viewHTML()+'</div>'+overlaysHTML()+'</div>';
}
function mobShell(){
  var foot=footerHTML();
  return '<div class="shell-mobile"><header class="m-nav"><div class="m-nav-in"><span class="wordmark">OAN<span class="dg">D</span>A</span><button type="button" class="btn-t" data-act="open-chat" style="min-height:40px;padding-right:0">Help</button></div></header><div class="m-body">'+viewHTML()+'</div>'
    +(foot?'<div class="m-footer"><div class="m-footer-in">'+foot+'</div></div>':"")
    +(S.view==="camera"?vCamera():"")+overlaysHTML()+'</div>';
}

/* ================= Render ================= */
function syncChrome(){
  var tb=document.querySelector(".toolbar");
  if(tb){try{document.documentElement.style.setProperty("--toolbar-h",tb.offsetHeight+"px");}catch(e){}}
  var crumb=document.getElementById("crumb");
  if(crumb)crumb.textContent=(CRUMB[S.view]||"")+" · "+(S.dev==="desktop"?"Desktop":"Mobile");
  var badge=document.getElementById("detectBadge");
  if(badge){
    var w=window.innerWidth||0;
    var modeLabel=S.mode==="auto"?"Auto":(S.mode==="desktop"?"Desktop":"Mobile");
    var devLabel=S.dev==="desktop"?"Desktop":"Mobile";
    badge.innerHTML=(S.mode==="auto"?"<b>Auto · "+devLabel+"</b> · "+esc(platformLabel())+" · "+w+"px":"<b>"+modeLabel+" preview</b> · detected "+S.detected);
  }
  var btns=document.querySelectorAll('[data-act="set-mode"]');
  for(var i=0;i<btns.length;i++)btns[i].setAttribute("aria-pressed",btns[i].getAttribute("data-mode")===S.mode?"true":"false");
  document.body.setAttribute("data-dev",S.dev);
  document.body.setAttribute("data-mode",S.mode);
}
function drawQR(){
  var c=document.getElementById("qr");if(!c||!c.getContext)return;
  var x=c.getContext("2d"),N=25,cell=c.width/N,seed=987654321;
  function rnd(){seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;}
  x.fillStyle="#FFFFFF";x.fillRect(0,0,c.width,c.height);x.fillStyle="#0B1526";
  function inFinder(cx,cy){return(cx<8&&cy<8)||(cx>=N-8&&cy<8)||(cx<8&&cy>=N-8);}
  for(var r=0;r<N;r++)for(var col=0;col<N;col++){if(inFinder(col,r))continue;if(rnd()>0.52)x.fillRect(col*cell,r*cell,Math.ceil(cell),Math.ceil(cell));}
  function finder(fx,fy){x.fillStyle="#0B1526";x.fillRect(fx*cell,fy*cell,7*cell,7*cell);x.fillStyle="#FFFFFF";x.fillRect((fx+1)*cell,(fy+1)*cell,5*cell,5*cell);x.fillStyle="#0B1526";x.fillRect((fx+2)*cell,(fy+2)*cell,3*cell,3*cell);}
  finder(0,0);finder(N-7,0);finder(0,N-7);
}
function afterRender(){
  if(S.view==="action"&&S.dev==="desktop")drawQR();
  var v=document.getElementById("camVideo");if(v&&S.stream){try{v.srcObject=S.stream;}catch(e){}}
  if(S.sheet&&!S._focusSheet){S._focusSheet=true;var b=document.querySelector('[data-act="confirm-deposit"]');if(b)b.focus();}
  if(S.dialog&&!S._focusDlg){S._focusDlg=true;var inp=document.getElementById("phoneInput");if(inp){inp.focus();try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(e){}}else{var cb=document.querySelector('.dlg [data-act="close-dialog"]');if(cb)cb.focus();}}
}
function render(){
  var stage=document.getElementById("stage");if(!stage)return;
  stage.innerHTML=S.dev==="desktop"?deskShell():mobShell();
  syncChrome();afterRender();
}

/* ================= Actions ================= */
function simScan(){S.source="desktop-scan";go("processing");toast("Phone scan finished. This page updated on its own");}
function openDialog(name){S.dialog=name;S._focusDlg=false;render();}
function handleAct(act,el){
  switch(act){
    case "restart":restart();break;
    case "set-mode":setMode(el.getAttribute("data-mode"));break;
    case "set-dev":setMode(el.getAttribute("data-dev"));break;
    case "sim-scan":simScan();break;
    case "open-text":openDialog("text");break;
    case "open-why":openDialog("why");break;
    case "open-chat":openDialog("chat");break;
    case "close-dialog":S.dialog=null;render();break;
    case "send-link":{
      var digits=S.phoneVal.replace(/\D/g,"");
      if(digits.length!==10){S.phoneErr=true;S._focusDlg=false;render();}
      else{S.dialog=null;S.phoneErr=false;toast("Link sent to •••"+digits.slice(-4));}
      break;
    }
    case "remove-file":{var side=el.getAttribute("data-side");S[side]=null;S[side+"Err"]="";render();break;}
    case "sample-images":useSamples();break;
    case "submit-upload":if(S.front&&S.back){S.source="upload";go("processing");}break;
    case "shutter":shutter();break;
    case "flash":S.cam.flash=!S.cam.flash;render();break;
    case "close-camera":go("action");break;
    case "practice":toast("Practice account is a demo link in this prototype");break;
    case "platform":toast("The trading platform is outside this prototype");break;
    case "chip":S.amount=parseInt(el.getAttribute("data-amt"),10);S.custom="";render();break;
    case "method":S.method=el.getAttribute("data-m");render();break;
    case "add-funds":
      if(S.amount==null||!(S.amount>0)){toast("Enter an amount greater than $0 to continue");}
      else{S.sheet=true;S._focusSheet=false;render();}
      break;
    case "close-sheet":S.sheet=false;render();break;
    case "confirm-deposit":S.sheet=false;go("funded");break;
  }
}

/* ================= Events ================= */
document.addEventListener("click",function(e){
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
    var chips=document.querySelectorAll(".chipbtn");for(var i=0;i<chips.length;i++){chips[i].classList.remove("sel");chips[i].setAttribute("aria-pressed","false");}
    var label=S.amount!=null&&S.amount>0?"Add "+fmtAmt(S.amount):"Add funds";
    var labels=document.querySelectorAll(".add-label");for(var j=0;j<labels.length;j++)labels[j].textContent=label;
  }
  if(e.target.id==="phoneInput"){
    S.phoneVal=e.target.value;
    if(S.phoneErr){S.phoneErr=false;e.target.classList.remove("bad");var hint=document.getElementById("phoneHint");if(hint)hint.style.display="none";}
  }
});
document.addEventListener("keydown",function(e){
  if(e.key==="Escape"){if(S.dialog){S.dialog=null;render();}else if(S.sheet){S.sheet=false;render();}else if(S.view==="camera"){go("action");}return;}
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

/* ================= Init ================= */
S.detected=detectDevice(); S.dev=S.detected;
render();
