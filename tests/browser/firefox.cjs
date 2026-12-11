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
    if (/goHomePage|doStudentMarkView|doDigitalAssignment/.test(url.pathname)) return send(200, 'ok');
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
  const screenshot = async (context,name) => {
    await evaluate(context,async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    const shot=await call('browsingContext.captureScreenshot',{context,origin:'document'});
    fs.writeFileSync(path.join(artifacts,name),Buffer.from(shot.data,'base64'));
  };
  const viewport = (context,width,height=900) => call('browsingContext.setViewport',{context,viewport:{width,height},devicePixelRatio:1});
  return {call,logs,evaluate,navigate,ready,click,setValue,screenshot,viewport};
}

async function main() {
  await startFixtures();
  const {call,logs,evaluate:js,navigate:nav,ready,click,setValue,screenshot,viewport}=await startFirefox();
  const page=(await call('browsingContext.getTree')).contexts[0].context;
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

  // Keep another tab active while the VTOP network update arrives.
  await nav(page,`${portal}qa/marks`);
  const other=(await call('browsingContext.create',{type:'tab',background:false})).context;
  await js(page,()=>fetch('/vtop/doStudentMarkView').then(r=>r.text()));
  await ready(page,'.vtop-mark-warning');
  assert.equal(await js(page,()=>document.querySelector('.vtop-mark-warning').textContent.includes('7.00')),true);
  await click(page,'#vtop-dark-toggle');
  await until('dark marks',()=>js(page,()=>document.documentElement.dataset.vtopDark==='true'));
  const darkWarning=await js(page,()=>getComputedStyle(document.querySelector('.vtop-mark-warning td')).backgroundColor);
  await call('browsingContext.close',{context:other}); await click(page,'#vtop-dark-toggle');
  await until('light marks',()=>js(page,()=>document.documentElement.dataset.vtopDark==='false'));
  const lightWarning=await js(page,()=>getComputedStyle(document.querySelector('.vtop-mark-warning td')).backgroundColor);
  assert.notEqual(darkWarning,lightWarning);
  pass('Background VTOP request updates the correct tab and red marks warnings work in both themes',{darkWarning,lightWarning});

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
