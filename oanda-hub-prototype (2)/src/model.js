/* Pure logic, no DOM: the state machine and input rules. Unit-tested in tests/. */
(function(root,f){var m=f();if(typeof module==="object"&&module.exports)module.exports=m;else root.OHModel=m;})(this,function(){
  var VIEWS=["action","upload","camera","processing","failed","review","verified","funded"];
  /* Allowed go() transitions. restart() and device switches reset state directly. */
  var EDGES={
    action:["camera","upload","processing"], camera:["action","upload","processing"], upload:["action","processing"],
    processing:["review","failed"], failed:["camera","upload","processing"], review:["verified"], verified:["funded"], funded:["action"]
  };
  function canGo(from,to){return from===to||(EDGES[from]||[]).indexOf(to)>-1;}
  function stepOf(view){return view==="review"?2:(view==="verified"||view==="funded")?3:1;}
  /* A scan can fail twice when "Failed scans" is on; the third attempt and every upload succeed. */
  function afterProcessing(source,failSim,fails){
    var isScan=source==="scan"||source==="desktop-scan";
    return(isScan&&failSim&&fails<2)?{view:"failed",fails:fails+1}:{view:"review",fails:fails};
  }
  function fmtAmt(n){if(n==null||isNaN(n))return "";return "$"+Number(n).toLocaleString("en-US",{maximumFractionDigits:2});}
  function parseAmt(v){var c=String(v).replace(/[^0-9.]/g,"");if(!c||(c.match(/\./g)||[]).length>1)return null;var n=parseFloat(c);return isNaN(n)?null:Math.round(n*100)/100;}
  function checkAmount(n,method,methods){
    var m=methods[method];
    if(n==null||!(n>0))return{ok:false,msg:"Enter an amount greater than $0 to continue"};
    if(n<m.min)return{ok:false,msg:"The minimum for "+m.short+" is "+fmtAmt(m.min)};
    if(n>m.max)return{ok:false,msg:"The most you can add by "+m.short+" at once is "+fmtAmt(m.max)};
    return{ok:true,msg:""};
  }
  function phoneDigits(v){return String(v).replace(/\D/g,"").replace(/^1(?=\d{10})/,"").slice(0,10);}
  function formatPhone(v){var d=phoneDigits(v);return d.length>6?"("+d.slice(0,3)+") "+d.slice(3,6)+"-"+d.slice(6):d.length>3?"("+d.slice(0,3)+") "+d.slice(3):d;}
  function isUSPhone(d){return /^[2-9]\d{9}$/.test(d);}
  return{VIEWS:VIEWS,EDGES:EDGES,canGo:canGo,stepOf:stepOf,afterProcessing:afterProcessing,fmtAmt:fmtAmt,parseAmt:parseAmt,checkAmount:checkAmount,phoneDigits:phoneDigits,formatPhone:formatPhone,isUSPhone:isUSPhone};
});
