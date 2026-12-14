// Click-through of the whole flow in jsdom: catches wiring errors between app.js, model.js and content.js.
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const sleep = ms => new Promise(r => setTimeout(r, ms));

test("desktop and mobile flows run end to end without errors", { timeout: 30000 }, async () => {
  const errors = [], vc = new VirtualConsole();
  vc.on("jsdomError", e => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = await JSDOM.fromFile(path.join(__dirname, "..", "index.html"), { runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window, d = w.document;
  w.addEventListener("error", e => errors.push(e.message));
  await new Promise(r => w.addEventListener("load", r));
  const click = sel => { const el = d.querySelector(sel); assert.ok(el, "missing " + sel); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); };

  assert.equal(w.S.view, "action"); assert.equal(w.S.dev, "desktop");
  assert.ok(d.querySelector("#stage h1"), "one h1 per view");
  assert.match(d.querySelector(".app-nav img.logo").src, /oanda-logo-flat-nav\.svg$/, "desktop shows the logo");
  click('[data-act="open-why"]'); assert.match(d.querySelector(".dlg").textContent, /PATRIOT/);
  click('[data-act="close-dialog"]'); await sleep(250);

  click('[data-go="upload"]'); await sleep(250);
  click('[data-act="sample-images"]'); click('[data-act="submit-upload"]'); await sleep(250); assert.equal(w.S.view, "processing");
  await sleep(3800); assert.equal(w.S.view, "review");
  click('[data-act="demo-approve"]'); await sleep(250); assert.equal(w.S.view, "verified");

  click('[data-act="method"][data-m="card"]'); click('[data-act="chip"][data-amt="5000"]'); click('[data-act="chip"][data-amt="1000"]');
  w.S.custom = ""; w.S.amount = 6000; click('[data-act="add-funds"]');
  assert.match(d.querySelector("#amtErr").textContent, /\$5,000/);
  click('[data-act="chip"][data-amt="500"]'); click('[data-act="add-funds"]');
  assert.ok(d.querySelector(".modalcard"), "confirm dialog opens");
  click('[data-act="confirm-deposit"]'); await sleep(250); assert.equal(w.S.view, "funded");
  click('[data-act="restart"]'); assert.equal(w.S.view, "action");

  click('[data-act="set-mode"][data-mode="mobile"]'); assert.equal(w.S.dev, "mobile");
  assert.match(d.querySelector(".m-nav img.logo").src, /oanda-logo-flat-nav\.svg$/, "mobile shows the same logo");
  click('[data-go="camera"]'); await sleep(250); assert.equal(w.S.view, "camera");
  click('[data-act="shutter"]'); await sleep(800); click('[data-act="shutter"]'); await sleep(1100);
  assert.equal(w.S.view, "processing");
  assert.deepEqual(errors, []);
  w.close();
});
