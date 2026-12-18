// Run: node build.js && node tests/browser/firefox.cjs
// Uses only Node.js 22+ and a locally installed Firefox; never opens the user's profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const fixture = require('./fixtures.cjs');

const root = path.resolve(__dirname, '../..');
const binary = process.env.FIREFOX_BINARY || (process.platform === 'darwin'
  ? '/Applications/Firefox.app/Contents/MacOS/firefox' : 'firefox');
const artifacts = path.resolve(process.env.VTOP_QA_ARTIFACTS || path.join(root, 'dist/qa-firefox'));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'vtop-firefox-qa-'));
const profile = path.join(temporary, 'profile');
const downloads = path.join(temporary, 'downloads');
const archive = path.join(temporary, 'vtop-plus.xpi');
const extensionHost = 'moz-extension://90909090-1111-1111-1111-909090909090';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/firefox/manifest.json')));
const report = { version: manifest.version, date: new Date().toISOString(), checks: [], limitations: ['Local fixtures; no authenticated live VTOP account in the isolated profile.'] };
const sockets = new Set();
let browser, websocket, proxy, tlsServer;
const gradeRequests = [];
let gradeFailure = false;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(label, check, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const result = await check();
    if (result) return result;
    await delay(80);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
function pass(name, details) {
  report.checks.push({ name, ...(details ? { details } : {}) });
  console.log(`PASS ${name}${details ? `: ${JSON.stringify(details)}` : ''}`);
}

async function startFixtures() {
  const serve = async (request, response) => {
    const url = new URL(request.url, `https://${request.headers.host}`);
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = new URLSearchParams(Buffer.concat(chunks).toString());
    const send = (status, content, headers = {}) => {
      response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
      response.end(content);
    };
    if (url.hostname === 'iprttcell.vit.ac.in') return send(200, `<!doctype html><html><body>
      <form><input id="email" type="email"><input id="password" type="password">
      <img id="captchaImage"><input id="captcha" maxlength="6"><button id="reloadCaptcha" type="button">Refresh</button>
      <button type="submit">Sign in</button></form>
      <script>
      window.submissions=0; document.querySelector('form').onsubmit=e=>{e.preventDefault();submissions++};
      window.renderCaptcha=(text,distorted=false)=>{const c=document.createElement('canvas');c.width=200;c.height=60;
      const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,200,60);x.fillStyle='black';x.font='30px '+(distorted.font||'Arial');
      if(distorted){
        for(let i=0;i<text.length;i++){x.save();x.translate(23+i*25,36+(i%3-1)*3);x.rotate((i%2?1:-1)*(distorted.tilt||0.16));x.fillText(text[i],0,0);x.restore();}
        x.lineWidth=0.65;x.beginPath();x.moveTo(2,6);x.lineTo(198,52);x.stroke();
        x.beginPath();x.moveTo(3,53);x.lineTo(198,16);x.stroke();
        for(let i=0;i<130;i++){x.fillStyle='rgba(0,0,0,0.4)';x.fillRect((i*73)%200,(i*31)%60,1,1);}
      }else{x.fillText(text,30,40);}
      document.querySelector('#captchaImage').src=c.toDataURL()};
      renderCaptcha('ABC234');document.querySelector('#reloadCaptcha').onclick=()=>renderCaptcha('XYZ789');
      </script></body></html>`);
    if (!['vtop.vit.ac.in', 'vtopcc.vit.ac.in'].includes(url.hostname)) return send(404, 'Outside fixture');
    if (url.pathname.endsWith('/StudentGradeHistory')) {
      gradeRequests.push({ host: url.hostname, method: request.method, authorizedID: body.get('authorizedID') });
      return send(gradeFailure ? 500 : 200, fixture.gradeHistory);
    }
    if (/downloadPdf|downloadCourseMaterialFacultyPdf|downloadSTudentDA/.test(url.pathname)) {
      return send(200, fixture.pdf(), { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="server_notes.pdf"' });
    }
    if (url.pathname.endsWith('/processViewStudentCourseDetail')) return send(200, fixture.course(url.searchParams.get('course')));
    if (url.pathname.endsWith('/processDigitalAssignment')) return send(200, fixture.assignmentDetails);
    if (url.pathname.endsWith('/StudentClassMessage')) return send(200, '<p>No messages</p>');
    if (/goHomePage|doStudentMarkView|doDigitalAssignment|sweetalert\.min\.js/.test(url.pathname)) return send(200, 'ok');
    let content = fixture.dashboard;
    if (url.pathname.endsWith('/qa/course')) content = `<div id="course-root">${fixture.course()}</div>`;
    if (url.pathname.endsWith('/qa/timetable')) content = fixture.timetable();
    if (url.pathname.endsWith('/qa/exams')) content = fixture.exams();
    if (url.pathname.endsWith('/qa/marks')) content = fixture.marks;
    if (url.pathname.endsWith('/qa/assignments')) content = fixture.assignments;
    if (url.pathname.endsWith('/qa/assignment-detail')) content = fixture.assignmentDetails;
    return send(200, fixture.shell(content));
  };
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=vtop.vit.ac.in', '-keyout', path.join(temporary, 'key.pem'), '-out', path.join(temporary, 'cert.pem')], { stdio: 'ignore' });
  tlsServer = https.createServer({ key: fs.readFileSync(path.join(temporary, 'key.pem')), cert: fs.readFileSync(path.join(temporary, 'cert.pem')) }, serve);
  await new Promise(resolve => tlsServer.listen(0, '127.0.0.1', resolve));
  proxy = http.createServer(serve);
  proxy.on('connect', (_request, client, head) => {
    const upstream = net.connect(tlsServer.address().port, '127.0.0.1', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      client.pipe(upstream); upstream.pipe(client);
    });
    for (const socket of [client, upstream]) {
      sockets.add(socket); socket.on('close', () => sockets.delete(socket));
      socket.on('error', () => { client.destroy(); upstream.destroy(); });
    }
  });
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve));
}

async function startFirefox() {
  const port = proxy.address().port;
  fs.mkdirSync(profile); fs.mkdirSync(downloads); fs.mkdirSync(artifacts, { recursive: true });
  const prefs = {
    'network.proxy.type': 1, 'network.proxy.http': '127.0.0.1', 'network.proxy.http_port': port,
    'network.proxy.ssl': '127.0.0.1', 'network.proxy.ssl_port': port, 'network.proxy.no_proxies_on': '',
    'browser.startup.homepage': 'about:blank', 'browser.startup.page': 0,
    'browser.download.folderList': 2, 'browser.download.dir': downloads, 'browser.download.useDownloadDir': true,
    'browser.download.always_ask_before_handling_new_types': false,
    'browser.helperApps.neverAsk.saveToDisk': 'image/png,application/pdf,application/octet-stream',
    'extensions.webextensions.uuids': JSON.stringify({ [manifest.browser_specific_settings.gecko.id]: extensionHost.slice('moz-extension://'.length) }),
  };
  fs.writeFileSync(path.join(profile, 'user.js'), Object.entries(prefs).map(([key,value])=>`user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`).join('\n'));
  execFileSync('/usr/bin/zip', ['-qr', archive, '.'], { cwd: path.join(root, 'dist/firefox') });
  browser = spawn(binary, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0', '--remote-allow-system-access', 'about:blank'],
    { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } });
  const endpoint = await new Promise((resolve,reject) => {
    const timer = setTimeout(()=>reject(new Error('Firefox BiDi startup timed out')),15000);
    let output = '';
    for (const stream of [browser.stdout,browser.stderr]) stream.on('data', data => {
      output = (output + data).slice(-64000);
      const match = output.match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    browser.once('error', reject);
    browser.once('exit', code => { clearTimeout(timer); reject(new Error(`Firefox exited (${code}) ${output}`)); });
  });
  websocket = new WebSocket(`${endpoint}/session`);
  await new Promise((resolve,reject)=>{websocket.addEventListener('open',resolve,{once:true});websocket.addEventListener('error',reject,{once:true});});
  let sequence = 0;
  const pending = new Map();
  const logs = [];
  websocket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.type === 'event') { if(data.method === 'log.entryAdded') logs.push(data.params); return; }
    const request = pending.get(data.id); if (!request) return;
    pending.delete(data.id); clearTimeout(request.timer);
    if (data.type === 'error') request.reject(new Error(`${request.method}: ${data.error}: ${data.message}`));
    else request.resolve(data.result);
  });
  const call = (method,params={}) => new Promise((resolve,reject)=>{
    const id = ++sequence;
    const timer = setTimeout(()=>{pending.delete(id);reject(new Error(`BiDi command timed out: ${method}`));},15000);
    pending.set(id,{resolve,reject,timer,method}); websocket.send(JSON.stringify({id,method,params}));
  });
  const session = await call('session.new',{capabilities:{alwaysMatch:{acceptInsecureCerts:true}}});
  report.firefox = session.capabilities.browserVersion;
  await call('session.subscribe',{events:['log.entryAdded']});
  const installed = await call('webExtension.install',{extensionData:{type:'path',path:archive}});
  assert.equal(installed.extension,manifest.browser_specific_settings.gecko.id);
  pass('Firefox installs the current build', { firefox:report.firefox, version:manifest.version });
  const evaluate = async (context, fn, ...args) => {
    const result = await call('script.evaluate',{target:{context},expression:`(async()=>{const value=await (${fn.toString()})(...${JSON.stringify(args)});return JSON.stringify(value===undefined?null:value)})()`,awaitPromise:true});
    if(result.type==='exception')throw new Error(result.exceptionDetails.text);
    return JSON.parse(result.result.value);
  };
  const navigate = (context,url) => call('browsingContext.navigate',{context,url,wait:'complete'});
  const ready = (context,selector) => until(selector,()=>evaluate(context,s=>Boolean(document.querySelector(s)),selector));
  const click = async (context,selector) => {
    const privileged = await evaluate(context, () => location.protocol === 'moz-extension:');
    if (privileged) return evaluate(context, selector => document.querySelector(selector).click(), selector);
    const point = await evaluate(context, async selector => {
      const node = document.querySelector(selector); if (!node) throw new Error(`Missing ${selector}`);
      node.scrollIntoView({block:'center',inline:'center'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const rect = node.getBoundingClientRect(); return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};
    },selector);
    await call('input.performActions',{context,actions:[{type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[
      {type:'pointerMove',x:point.x,y:point.y,origin:'viewport'},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]});
  };
  const setValue = (context,selector,value,event='input') => evaluate(context,(selector,value,event)=>{
    const node=document.querySelector(selector); node.value=value; node.dispatchEvent(new Event(event,{bubbles:true}));
  },selector,value,event);
  const screenshot = async (context,name,origin='document') => {
    await evaluate(context,async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    const shot=await call('browsingContext.captureScreenshot',{context,origin});
    fs.writeFileSync(path.join(artifacts,name),Buffer.from(shot.data,'base64'));
  };
  const viewport = (context,width,height=900) => call('browsingContext.setViewport',{context,viewport:{width,height},devicePixelRatio:1});
  return {call,logs,evaluate,navigate,ready,click,setValue,screenshot,viewport};
}

async function main() {
  await startFixtures();
  const {call,logs,evaluate:js,navigate:nav,ready,click,setValue,screenshot,viewport}=await startFirefox();
  const page=(await call('browsingContext.getTree')).contexts[0].context;
  const checkIprtt = async () => {
  await nav(page,'https://iprttcell.vit.ac.in/user-login');
  await until('IPRTT local OCR',()=>js(page,()=>document.querySelector('#captcha').value==='ABC234'),45000);
  assert.equal(await js(page,()=>document.querySelector('[role=status]').textContent),'');
  const cases = ['ABC234','XYZ789','QF1ATP','M7B9K4','6DX3HR','W2N8EP','AV5UC7','R9T4FG'];
  const readings=[];
  for (const expected of cases) {
    await js(page,text=>{document.querySelector('#captcha').value='';window.renderCaptcha(text,true);},expected);
    await until('distorted OCR starts',()=>js(page,()=>!!document.querySelector('iframe')||!!document.querySelector('#captcha').value));
    await until('distorted OCR finishes',()=>js(page,()=>!document.querySelector('iframe')&&
      !document.querySelector('[role=status]').textContent.includes('reading')),65000);
    const actual=await js(page,()=>document.querySelector('#captcha').value);
    readings.push({expected,actual,status:await js(page,()=>document.querySelector('[role=status]').textContent)});
  }
  const heldOut=['H6P2VN','8GK3XA','C7RM5E','TP9D4Z','N2VE6B','KX4H7S','F3L8UC','9AW5DR'];
  const freshReadings=[];
  for(const [index,expected] of heldOut.entries()) {
    await js(page,({text,index})=>{
      document.querySelector('#captcha').value='';
      window.renderCaptcha(text,{font:index%2?'Verdana':'Arial',tilt:index%2?0.12:0.2});
    },{text:expected,index});
    await until('fresh OCR starts',()=>js(page,()=>!!document.querySelector('iframe')||!!document.querySelector('#captcha').value));
    await until('fresh OCR finishes',()=>js(page,()=>!document.querySelector('iframe')&&
      !document.querySelector('[role=status]').textContent.includes('reading')),65000);
    freshReadings.push({expected,actual:await js(page,()=>document.querySelector('#captcha').value)});
  }
  console.log('IPRTT fresh benchmark '+JSON.stringify(freshReadings));
  report.iprttFreshReadings=freshReadings;
  report.iprttReadings=readings;
  console.log('IPRTT distortion benchmark '+JSON.stringify(readings));

  assert.equal(readings.filter(r=>r.actual===r.expected).length,cases.length);
  assert.equal(freshReadings.filter(r=>r.actual===r.expected).length,heldOut.length);
  await js(page,()=>{document.querySelector('#captcha').value='';window.renderCaptcha('ABC234');});
  await until('restored clean OCR',()=>js(page,()=>document.querySelector('#captcha').value==='ABC234'),65000);
  assert.equal(await js(page,()=>window.submissions),0);
  await click(page,'#reloadCaptcha');
  await until('IPRTT refresh OCR',()=>js(page,()=>document.querySelector('#captcha').value==='XYZ789'),45000);
  assert.equal(await js(page,()=>window.submissions),0);
  await click(page,'#reloadCaptcha');
  await click(page,'#captcha');
  await call('input.performActions',{context:page,actions:[{type:'key',id:'typing',actions:[
    {type:'keyDown',value:'Q'},{type:'keyUp',value:'Q'}]}]});
  await until('manual edit stops OCR',()=>js(page,()=>!document.querySelector('iframe')));
  assert.match(await js(page,()=>document.querySelector('#captcha').value),/Q/);
  await nav(page,'https://iprttcell.vit.ac.in/other-page');
  assert.equal(await js(page,()=>!!document.querySelector('[role=status]')),false);
  pass('IPRTT local OCR fills synthetic images, refreshes the result, and never submits login');

  };
  if (process.env.VTOP_QA_IPRTT_ONLY) { await checkIprtt(); await call("session.end"); return; }
  const portal='https://vtop.vit.ac.in/vtop/';
  await viewport(page,1366);
  await nav(page,portal); await ready(page,'#vtop-navbar');
  await click(page,'#vtop-dark-toggle');
  await until('black dark theme',()=>js(page,()=>getComputedStyle(document.body).backgroundColor==='rgb(16, 17, 19)'));
  assert.deepEqual(await js(page,()=>({overrides:document.querySelectorAll('style.darkreader--override').length,nav:getComputedStyle(document.querySelector('.navbar')).backgroundColor})),{overrides:1,nav:'rgb(24, 25, 28)'});
  await screenshot(page,'dashboard-dark.png');
  await click(page,'#vtop-dark-toggle');
  await until('native light theme',()=>js(page,()=>getComputedStyle(document.body).backgroundColor==='rgb(255, 255, 255)'));
  assert.equal(await js(page,()=>document.querySelectorAll('style.darkreader--override').length),0);
  pass('Black dark theme and light mode restore with one override');

  await click(page,'#vtop-more-pins-btn');
  await setValue(page,'#vtop-more-pins-menu input[type=search]','library');
  assert.equal(await js(page,()=>document.querySelectorAll('.vtop-pin-row:not([hidden])').length),1);
  await click(page,'#vtop-more-pins-menu input[value="library/Library"]');
  await click(page,'#vtop-more-pins-menu button[aria-label="Close pin options"]');
  await click(page,'[data-vtop-url="library/Library"]');
  assert.equal(await js(page,()=>location.hash),'#library');
  await nav(page,portal); await ready(page,'[data-vtop-url="library/Library"]');
  pass('More Pins search, saved selection, and native routing');

  await click(page,'[data-vtop-url="vtop-plus:gpa"]');
  const planner=await until('calculator tab',async()=> (await call('browsingContext.getTree')).contexts.find(c=>c.url.includes('/html/gpa.html')));
  assert.match(planner.url,/\?tab=\d+$/);
  await until('official import',()=>js(planner.context,()=>document.querySelector('#official-status')?.textContent.includes('Imported from Grade History')));
  assert.equal(await js(planner.context,()=>document.querySelector('#current-cgpa').value),'9.17');
  assert.equal(await js(planner.context,()=>document.querySelector('#completed-credits').value),'97');
  assert.equal(await js(planner.context,()=>document.querySelector('#earned-credits').value),'95');
  await setValue(planner.context,'#target-cgpa','9.20'); await setValue(planner.context,'#next-credits','25');
  assert.equal(await js(planner.context,()=>document.querySelector('#required-gpa').textContent),'9.32');
  await until('planner autosave',()=>js(planner.context,async()=> (await browser.storage.local.get('vtopGPAPlanner')).vtopGPAPlanner?.target==='9.20'));
  await call('browsingContext.reload',{context:planner.context,wait:'complete'});
  await until('planner restored',()=>js(planner.context,()=>document.querySelector('#required-gpa')?.textContent==='9.32'));
  assert.equal(gradeRequests.length,1);
  pass('Automatic GPA/credits import, target calculation, autosave, and request cache');
  assert.equal(await js(planner.context,()=>document.documentElement.scrollWidth<=innerWidth),true);

  const popup=(await call('browsingContext.create',{type:'tab'})).context;
  await nav(popup,`${extensionHost}/html/popup.html`);
  await until('popup sync',()=>js(popup,()=>document.querySelector('#cgpa-value')?.textContent==='9.17'));
  assert.equal(await js(popup,()=>document.querySelector('#extension-version').textContent),`v${manifest.version}`);
  assert.deepEqual(await js(popup,()=>[...document.querySelectorAll('footer a')].map(a=>new URL(a.href).hostname)),['github.com']);
  await click(popup,'#toggle-cgpa');
  assert.equal(await js(popup,()=>document.querySelector('#cgpa-value').textContent),'••••');
  await call('browsingContext.reload',{context:popup,wait:'complete'});
  await until('privacy persistence',()=>js(popup,()=>document.querySelector('#cgpa-value')?.textContent==='••••'));
  await click(popup,'#toggle-cgpa'); gradeFailure=true;
  await click(popup,'#refresh-cgpa');
  await until('grade error',()=>js(popup,()=>document.querySelector('#cgpa-status')?.textContent.includes('Could not load Grade History')));
  assert.match(await js(popup,()=>document.querySelector('#cgpa-status').textContent),/Saved Grade History/);
  gradeFailure=false;
  pass('Popup CGPA, GitHub-only footer, persisted privacy, and saved-data error status');
  await call('browsingContext.close',{context:planner.context}); await call('browsingContext.close',{context:popup});

  await nav(page,`${portal}qa/course`); await ready(page,'#vit-ext-academic-year-filter');
  assert.equal(await js(page,()=>document.querySelector('select[name=materials_length]').value),'50');
  await setValue(page,'#vit-ext-academic-year-filter','2025-26','change');
  await click(page,'[data-sem-key=winter]');
  assert.equal(await js(page,()=>document.querySelector('#courseId').options.length),2);
  const sizes=await js(page,()=>[...document.querySelectorAll('#vit-ext-semester-filter select, #vit-ext-semester-filter button')].map(e=>Math.round(e.getBoundingClientRect().height)));
  assert.ok(sizes.every(height=>height===34));
  await nav(page,`${portal}qa/course`);
  await until('saved course filters',()=>js(page,()=>document.querySelector('#vit-ext-academic-year-filter')?.value==='2025-26'&&document.querySelector('#courseId')?.options.length===2));
  await setValue(page,'#courseId','CS104','change');
  await until('new course response',()=>js(page,()=>document.querySelector('#courseId')?.value==='CS104'&&!document.querySelector('[data-materials]')?.hidden&&document.querySelector('#vit-course-material-select-all')?.disabled===false));
  await click(page,'#vit-course-material-select-all');
  await click(page,'#vit-course-download-selected');
  await delay(500);
  await until('PDF files',()=>fs.readdirSync(downloads).filter(f=>f.endsWith('.pdf')).length>=2);
  const pdfs=fs.readdirSync(downloads).filter(f=>f.endsWith('.pdf'));
  for(const file of pdfs) assert.equal(fs.readFileSync(path.join(downloads,file)).subarray(0,5).toString(),'%PDF-');
  pass('Course filters, aligned controls, 50 rows, saved preferences, and real bulk PDFs',pdfs);
  await viewport(page,390);
  assert.equal(await js(page,()=>document.querySelector('#b5-pagewrapper').scrollWidth<=innerWidth),true);
  await viewport(page,1366);

  await nav(page,`${portal}qa/timetable`); await ready(page,'#vit-ext-timetable');
  const placements=await js(page,()=>[...document.querySelectorAll('#vit-ext-timetable td .course-venue')].map(e=>e.textContent).sort());
  await click(page,'#vit-ext-timetable [data-layout=horizontal]');
  await delay(500);
  assert.equal(await js(page,()=>document.querySelectorAll('#vit-ext-timetable td .course-venue').length),placements.length);
  assert.ok(placements.some(t=>t.includes('SJT-G18')));
  await js(page,()=>[...document.querySelectorAll('#vit-ext-timetable button')].find(button=>button.textContent==='Download PNG').click());
  const png=await until('actual PNG download',()=>{
    const file=path.join(downloads,'VTOP-timetable-horizontal.png');
    if (!fs.existsSync(file)) return false;
    try {
      const data=fs.readFileSync(file);
      return data.length>=24 && data.subarray(1,4).toString()==='PNG' ? path.basename(file) : false;
    } catch { return false; }
  });
  const image=fs.readFileSync(path.join(downloads,png)); assert.equal(image.subarray(1,4).toString(),'PNG');
  const dimensions={width:image.readUInt32BE(16),height:image.readUInt32BE(20),placements:placements.length};
  assert.ok(dimensions.width>1366&&dimensions.height>200);
  fs.copyFileSync(path.join(downloads,png),path.join(artifacts,png));
  await nav(page,`${portal}qa/timetable`);
  await until('saved layout',()=>js(page,()=>document.querySelector('#vit-ext-timetable')?.dataset.layout==='horizontal'));
  await viewport(page,390);
  assert.equal(await js(page,()=>document.querySelector('#vit-ext-timetable').getBoundingClientRect().right<=innerWidth&&document.querySelector('#vit-ext-timetable .tt-scroll').clientWidth<=innerWidth),true);
  await viewport(page,1366);
  pass('Compact timetable layouts preserve courses, persist, contain mobile scrolling, and download full PNG',dimensions);

  // Use a clean tab for the table-sort QA. The timetable canvas/download work
  // above can leave a browser task in flight while Firefox is painting.
  const examPage=(await call('browsingContext.create',{type:'tab'})).context;
  await viewport(examPage,1366);
  await nav(examPage,`${portal}qa/exams`); await ready(examPage,'.es-section[data-section=CAT1]');
  assert.deepEqual(await js(examPage,()=>[...document.querySelectorAll('.es-section')].map(s=>s.dataset.section)),['FAT','CAT2','CAT1']);
  const codes=section=>js(examPage,section=>[...document.querySelectorAll(`.es-section[data-section="${section}"] tbody .col-code`)].map(e=>e.textContent),section);
  const original=await codes('FAT');
  await click(examPage,'.es-section[data-section=FAT] [data-sort=examDate]');
  assert.deepEqual(await codes('FAT'),['CS102','CS103','CS101','CS104']);
  await delay(1000);
  const fatOrder=await codes('FAT');
  await click(examPage,'.es-section[data-section=CAT2] [data-sort=courseCode]');
  assert.deepEqual(await codes('FAT'),fatOrder);
  for(const key of ['sNo','courseCode','courseTitle','courseType','slot','examSession','examTime','venueSeat']) {
    await click(examPage,`.es-section[data-section=FAT] [data-sort=${key}]`);
    assert.equal(await js(examPage,key=>document.querySelector(`.es-section[data-section=FAT] [data-sort="${key}"]`).parentElement.getAttribute('aria-sort'),key),'ascending');
  }
  await click(examPage,'.es-section[data-section=FAT] .es-reset-sort'); assert.deepEqual(await codes('FAT'),original);
  assert.equal(await js(examPage,()=>document.querySelector('.es-section[data-section=CAT2] .es-reset-sort').hidden),false);
  await click(examPage,'.es-tab[data-tab=CAT2]'); await click(examPage,'.es-tab[data-tab=All]');
  assert.equal(await js(examPage,()=>document.querySelector('.es-section[data-section=CAT2] .es-reset-sort').hidden),false);
  assert.equal(await js(examPage,()=>[...document.querySelectorAll('.es-section')].some(s=>/click a column heading/i.test(s.innerText))),false);
  await viewport(examPage,390);
  assert.equal(await js(examPage,()=>document.querySelector('#vit-ext-exam-schedule').getBoundingClientRect().right<=innerWidth&&document.querySelector('#vit-ext-exam-schedule').scrollWidth<=innerWidth),true); await viewport(examPage,1366);
  await call('browsingContext.close',{context:examPage});
  pass('All exam columns, chronological dates, keyboard sorting, independent section orders, resets, and mobile layout');

  await call('browsingContext.activate',{context:page});
  await nav(page,`${portal}qa/marks`);
  await ready(page,'#vtop-navbar');
  const totalsSelector='[data-vtop-ui="marks-totals"] tbody tr';
  const totalRows=()=>js(page,selector=>[...document.querySelectorAll(selector)]
    .map(row=>[...row.cells].map(cell=>cell.textContent)),totalsSelector);
  await js(page,async()=>{
    const table=document.querySelector('table.customTable');
    window.originalMarks=table.outerHTML;
    window.originalRow=table.querySelector('.tableContent-level1');
    window.originalRow.addEventListener('click',()=>{window.rowClicked=true;});
    await fetch('/vtop/doStudentMarkView');
    await fetch('/vtop/sweetalert.min.js');
  });
  await ready(page,totalsSelector);
  assert.deepEqual(await totalRows(),[['','Total so far','100.00','60.00','','71.67','43.00','']]);
  // Keep the portal active, as it is when the user opens the toolbar popup.
  const marksPopup=(await call('browsingContext.create',{type:'tab',background:true})).context;
  const warningColors=[];
  for (const theme of ['light','dark']) {
    if (theme==='dark') await click(page,'#vtop-dark-toggle');
    await call('browsingContext.activate',{context:page});
    await nav(marksPopup,`${extensionHost}/html/popup.html`);
    await ready(marksPopup,'#marks-summary:not([hidden])');
    await click(marksPopup,'#marks-summary summary');
    const summary=await js(marksPopup,()=>document.querySelector('#marks-courses').innerText);
    assert.match(summary,/STS101 · Soft Skills/);
    assert.doesNotMatch(summary,/Class average/);
    assert.match(summary,/43\.00\/60\.00/);
    assert.match(summary,/Lost weightage 17\.00/);
    assert.match(summary,/FAT minimum 7\.00/);
    warningColors.push(await js(marksPopup,()=>getComputedStyle(document.querySelector('.marks-warning')).color));
  }
  assert.notEqual(warningColors[0],warningColors[1]);
  await click(page,'#vtop-dark-toggle');
  await until('light marks',()=>js(page,()=>document.documentElement.dataset.vtopDark==='false'));
  // Allow the delayed assignment notification from the shared script to arrive.
  await delay(400);
  assert.equal(await js(page,()=>{
    window.originalRow.click();
    return window.rowClicked && window.originalRow.isConnected &&
      document.querySelector('table.customTable').outerHTML===window.originalMarks &&
      !document.querySelector('[data-vit-da-column]');
  }),true);
  const readMarks=()=>js(marksPopup,async()=>{
    const [tab]=await browser.tabs.query({active:true,currentWindow:true});
    return browser.tabs.sendMessage(tab.id,{message:'get-visible-marks'});
  });
  await js(page,()=>{ window.originalRow.cells[5].hidden=true; });
  assert.deepEqual(await readMarks(),[]);
  await until('hidden score removes total',async()=>!(await totalRows()).length);
  await js(page,()=>{
    window.originalRow.cells[5].hidden=false;
    window.originalRow.cells[5].textContent='Pending';
  });
  assert.deepEqual(await readMarks(),[]);
  await js(page,()=>{
    window.originalRow.cells[5].textContent='0';
    window.originalRow.cells[6].textContent='0';
  });
  await ready(page,totalsSelector);
  assert.equal((await totalRows())[0][6],'0.00');
  await js(page,()=>{
    window.originalRow.cells[5].textContent='75';
    window.originalRow.cells[6].textContent='45';
  });
  assert.equal((await readMarks())[0].weighted,45);
  await js(page,()=>{ document.querySelector('.tableHeader-level1').cells[7].textContent='Class Average'; });
  assert.equal((await readMarks())[0].classAverage,40);
  // A hidden semester must never leak into the active one, in either wrapper.
  await js(page,()=>{
    const copy=document.querySelector('table.customTable').cloneNode(true);
    document.querySelector('#page-wrapper').append(copy);
    copy.querySelector('.tableContent').cells[2].textContent='CS102';
    const table=copy.querySelector('.customTable-level1');
    const next=table.rows[1].cloneNode(true);
    next.style.background='yellow';
    next.cells[5].textContent='50';
    next.cells[6].textContent='20';
    next.cells[3].textContent='40';
    table.tBodies[0].append(next);
    for (const row of table.tBodies[0].rows) row.insertBefore(row.cells[6],row.cells[5]);
  });
  assert.deepEqual((await readMarks()).map(row=>row.course),['STS101']);
  await js(page,()=>{
    document.querySelector('#b5-pagewrapper').hidden=true;
    document.querySelector('#page-wrapper').hidden=false;
  });
  const legacy=await readMarks();
  assert.deepEqual(legacy.map(({course,scored,weighted,weight})=>[course,scored,weighted,weight]),
    [['CS102',125,65,100]]);
  await until('final total aligned to reordered columns',async()=>(await totalRows())[0]?.[1]==='Total');
  assert.deepEqual(await totalRows(),[['','Total','200.00','100.00','','65.00','125.00','80.00']]);
  await js(page,()=>{
    document.querySelector('#page-wrapper .customTable-level1 tbody').insertAdjacentHTML('beforeend',
      '<tr class="tableHeader-level1" id="native-total"><td></td><td>Total</td><td>200</td></tr>');
  });
  await until('native total takes precedence',async()=>!(await totalRows()).length);
  assert.equal(await js(page,()=>document.querySelector('#native-total').cells[2].textContent),'200');
  await js(page,()=>document.querySelector('#native-total').remove());
  await ready(page,totalsSelector);
  await js(page,()=>{ document.querySelector('#page-wrapper .tableHeader-level1').cells[5].textContent='Other'; });
  assert.deepEqual(await readMarks(),[]);
  await js(page,()=>{
    document.querySelector('#page-wrapper').hidden=true;
    document.querySelector('#b5-pagewrapper').hidden=false;
  });
  assert.equal((await readMarks()).length,1);
  await until('active semester restored',async()=>(await totalRows())[0]?.[1]==='Total so far');
  await js(page,()=>document.body.insertAdjacentHTML('afterbegin',
    '<p role="alert">Unauthorized browser extension detected. Please disable it and reload the page to view your marks.</p>'));
  assert.deepEqual(await readMarks(),[]);
  await until('portal warning removes totals',async()=>!(await totalRows()).length);
  assert.match(await js(page,()=>document.querySelector('[role=alert]').innerText),/Unauthorized browser extension/);
  await js(page,()=>{
    document.querySelector('[role=alert]').remove();
    const table=document.querySelector('#b5-pagewrapper table.customTable');
    for (let i=1;i<10;i++) {
      const copy=table.cloneNode(true);
      copy.querySelector('.tableContent').cells[2].textContent='CS'+i;
      table.parentNode.append(copy);
    }
  });
  await until('one row per course',async()=>(await totalRows()).length===10);
  const aligned=()=>js(page,selector=>{
    const totals=[...document.querySelectorAll(selector)];
    const tables=[...document.querySelectorAll('#b5-pagewrapper .customTable-level1')];
    return tables.length===totals.length && tables.every((table,i)=>{
      const box=table.getBoundingClientRect();
      const total=totals[i].getBoundingClientRect();
      return Math.abs(box.bottom-total.top)<1 && total.bottom<=table.parentElement.getBoundingClientRect().bottom+1 &&
        [...table.rows[0].cells].every((cell,j)=>{
          const a=cell.getBoundingClientRect(), b=totals[i].cells[j].getBoundingClientRect();
          return Math.abs(a.x-b.x)<1 && Math.abs(a.width-b.width)<1;
        });
    });
  },totalsSelector);
  await until('totals aligned below each assessment table',aligned);
  await js(page,()=>{
    const wrap=document.querySelector('#b5-pagewrapper');
    wrap.style.cssText='height:360px;overflow:auto;width:460px';
    wrap.scrollTop=wrap.scrollHeight;
    wrap.scrollLeft=wrap.scrollWidth;
  });
  await until('totals track scrolling and resize',aligned);
  await js(page,()=>{
    const table=document.querySelector('#b5-pagewrapper .customTable-level1');
    const row=table.rows[1];
    const assessments=[[15,15,11,11],[15,15,13,13],[30,15,21,10.5],[30,15,19,9.5],[50,40,36,28.8]];
    for(const [i,values] of assessments.entries()){
      const r=i===0?row:row.cloneNode(true);
      [2,3,5,6].forEach((idx,j)=>{r.cells[idx].textContent=values[j];});
      r.cells[0].textContent=i+1;
      r.cells[1].textContent=i===4?'Final Assessment Test':'Assessment '+(i+1);
      if(i) table.tBodies[0].append(r);
    }
    table.rows[0].cells[7].textContent='Remark';
  });
  await until('complete course total',async()=>(await totalRows())[0]?.[1]==='Total');
  assert.deepEqual((await totalRows())[0],['','Total','140.00','100.00','','100.00','72.80','']);
  await until('alignment after adding final exam',aligned);
  await js(page,()=>document.querySelector('#b5-pagewrapper').removeAttribute('style'));
  await until('alignment on wide screens',aligned);
  await screenshot(page,'marks-totals.png','viewport');
  await js(page,()=>window.scrollTo(0,document.body.scrollHeight));
  await until('last course total scrolls into view',async()=>await aligned() && await js(page,selector=>{
    const rect=[...document.querySelectorAll(selector)].at(-1).getBoundingClientRect();
    return rect.top>0 && rect.bottom<=innerHeight;
  },totalsSelector));
  await js(page,()=>document.querySelector('#b5-pagewrapper').replaceChildren());
  await until('leaving Marks View clears totals',async()=>!(await totalRows()).length);
  await call('browsingContext.close',{context:marksPopup});
  pass('Marks View totals update across semesters, preserve native rows and warnings, and match the popup in both themes');

  await nav(page,`${portal}qa/assignments`);
  await js(page,()=>fetch('/vtop/doDigitalAssignment').then(r=>r.text()));
  await until('assignment result',()=>js(page,()=>document.querySelector('[data-vit-da-column=status]')?.nextElementSibling&&document.querySelector('.view-pdf-btn-main')));
  const assignment=await js(page,()=>({columns:document.querySelector('tr.tableHeader').cells.length,rows:[...document.querySelectorAll('tr.tableContent')].map(r=>r.cells.length),dues:document.querySelector('tr.tableContent [data-vit-da-column=upcoming]').textContent,status:document.querySelector('tr.tableContent [data-vit-da-column=status]').textContent}));
  assert.equal(assignment.columns,10);assert.deepEqual(assignment.rows,[10]);assert.match(assignment.dues,/10-Dec-2030/);assert.match(assignment.status,/Uploaded/);
  await click(page,'.view-pdf-btn-main');
  const preview=await until('assignment PDF preview',async()=> (await call('browsingContext.getTree')).contexts.find(c=>c.url.startsWith('blob:')));
  await call('browsingContext.close',{context:preview.context});
  pass('Assignment due/upload columns and uploaded PDF preview',assignment);

  await nav(page,'https://vtopcc.vit.ac.in/vtop/');
  await js(page,()=>fetch('/vtop/goHomePage').then(r=>r.text())); await ready(page,'#vtop-navbar-cc');
  assert.equal(await js(page,()=>document.querySelectorAll('#vtop-navbar').length),0);
  assert.equal(await js(page,()=>document.querySelectorAll('#vtop-more-pins-btn').length),1);
  await click(page,'[data-vtop-url="examinations/StudentMarkView"]');
  assert.equal(await js(page,()=>location.hash),'#marks');
  pass('Chennai has exactly one toolbar and working native Marks routing');

  await checkIprtt();

  const errors=logs.filter(entry=>entry.level==='error');
  report.consoleErrors=errors;
  assert.equal(errors.length,0,JSON.stringify(errors));
  pass('No Firefox JavaScript or extension console errors');
  await call('session.end');
}

main().catch(error=>{report.error=error.stack;console.error(error);process.exitCode=1;}).finally(async()=>{
  websocket?.close();
  if(browser&&!browser.killed){browser.kill();await Promise.race([new Promise(resolve=>browser.once('exit',resolve)),delay(2000)]);}
  for(const socket of sockets)socket.destroy();proxy?.closeAllConnections();tlsServer?.closeAllConnections();proxy?.close();tlsServer?.close();
  fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'report.json'),JSON.stringify(report,null,2)+'\n');
  fs.rmSync(temporary,{recursive:true,force:true});console.log(`Firefox QA evidence: ${artifacts}`);
});
