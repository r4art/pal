const test=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),path=require("path");
const M=require("../src/model.js"),C=require("../src/content.js");
test("every view is reachable from action and funded is reachable",()=>{
  const seen=new Set(["action"]),q=["action"];
  while(q.length){const v=q.shift();for(const n of M.EDGES[v]||[])if(!seen.has(n)){seen.add(n);q.push(n);}}
  assert.deepEqual([...seen].sort(),[...M.VIEWS].sort());
});
test("illegal jumps are rejected, same-view is allowed",()=>{
  assert.equal(M.canGo("action","funded"),false);assert.equal(M.canGo("review","action"),false);
  assert.equal(M.canGo("verified","verified"),true);assert.equal(M.canGo("failed","upload"),true);
});
test("step numbers drive the tracker",()=>{
  for(const v of["action","upload","camera","processing","failed"])assert.equal(M.stepOf(v),1);
  assert.equal(M.stepOf("review"),2);assert.equal(M.stepOf("verified"),3);assert.equal(M.stepOf("funded"),3);
});
test("scan fails twice with the toggle on, then passes; uploads never fail",()=>{
  let r=M.afterProcessing("scan",true,0);assert.deepEqual(r,{view:"failed",fails:1});
  r=M.afterProcessing("desktop-scan",true,1);assert.deepEqual(r,{view:"failed",fails:2});
  assert.deepEqual(M.afterProcessing("scan",true,2),{view:"review",fails:2});
  assert.equal(M.afterProcessing("upload",true,0).view,"review");
  assert.equal(M.afterProcessing("scan",false,0).view,"review");
});
test("deposit amounts: cents, junk, per-method limits",()=>{
  assert.equal(M.parseAmt("12.345"),12.35);assert.equal(M.parseAmt("1,000"),1000);assert.equal(M.parseAmt("1.2.3"),null);assert.equal(M.parseAmt("abc"),null);
  const chk=(n,m)=>M.checkAmount(n,m,C.methods);
  assert.equal(chk(null,"ach").ok,false);assert.equal(chk(0,"ach").ok,false);assert.equal(chk(500,"ach").ok,true);
  assert.equal(chk(999,"wire").ok,false);assert.match(chk(999,"wire").msg,/minimum.*\$1,000/);
  assert.equal(chk(5001,"card").ok,false);assert.match(chk(5001,"card").msg,/\$5,000/);assert.equal(chk(5000,"card").ok,true);
});
test("phone: formats as typed, accepts +1, rejects bad area codes",()=>{
  assert.equal(M.formatPhone("5551234567"),"(555) 123-4567");assert.equal(M.formatPhone("+1 555 123 4567"),"(555) 123-4567");
  assert.equal(M.formatPhone("55"),"55");assert.equal(M.formatPhone("555123"),"(555) 123");
  assert.equal(M.isUSPhone("5551234567"),true);assert.equal(M.isUSPhone("1551234567"),false);assert.equal(M.isUSPhone("555123"),false);
});
test("app.js only navigates to declared views",()=>{
  const js=fs.readFileSync(path.join(__dirname,"..","src","app.js"),"utf8");
  const used=new Set([...js.matchAll(/\bgo\("(\w+)"\)/g)].map(m=>m[1]).concat([...js.matchAll(/data-go="(\w+)"/g)].map(m=>m[1])));
  for(const v of used)assert.ok(M.VIEWS.includes(v),"unknown view: "+v);
});
test("every payment method has copy and sane limits",()=>{
  for(const [k,m] of Object.entries(C.methods)){for(const f of["name","sub","short","arrives","fee"])assert.ok(m[f],k+"."+f);assert.ok(m.min>0&&m.max>m.min,k);}
});
