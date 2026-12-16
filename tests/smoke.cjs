const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 try{
 const ctx=await browser.newContext({permissions:['microphone','clipboard-read','clipboard-write']});
 await ctx.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({path:path.join(__dirname,'mock-peer.js'),contentType:'application/javascript'}));
 // Screen chooser is replaced by a canvas + audio track to make tests deterministic.
 await ctx.addInitScript(()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const x=canvas.getContext('2d');let n=0;setInterval(()=>{x.fillStyle=n++%2?'#11aa66':'#5544aa';x.fillRect(0,0,1280,720)},33);const s=canvas.captureStream(30);const ac=new AudioContext(),osc=ac.createOscillator(),dst=ac.createMediaStreamDestination();osc.connect(dst);osc.start();ac.resume();s.addTrack(dst.stream.getAudioTracks()[0]);return s}});
 const errors=[];const a=await ctx.newPage();a.on('pageerror',e=>errors.push(e.message));const b=await ctx.newPage();b.on('pageerror',e=>errors.push(e.message));
 const url=process.env.RELAY_URL||'http://localhost:8765';
 await a.goto(url);await a.screenshot({path:'relay-preview.png'});await a.click('#start');await a.waitForFunction(()=>!document.querySelector('#copy').disabled);
 const link=await a.evaluate(()=>shareLink());assert.ok(link.includes('#room=relay-'));
 await b.goto(link);await b.click('#start');await a.waitForSelector('#approval[open]');await a.click('#accept');
 await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('Verbunden'),{},{timeout:25000})));
 await a.click('#mic');await a.waitForFunction(()=>document.querySelector('#selfMic').textContent==='Mikrofon an');
 await b.click('#mic');await b.waitForFunction(()=>document.querySelector('#selfMic').textContent==='Mikrofon an');
 await a.click('#share');await b.waitForFunction(()=>document.querySelector('#stage').classList.contains('has-video'));
 await b.waitForFunction(()=>document.querySelector('#remoteVideo').videoWidth>0);
 assert.ok((await b.locator('#streamInfo').textContent()).includes('mit Stream-Sound'));
 await b.evaluate(()=>{const e=document.querySelector('#streamVolume');e.value='40';e.dispatchEvent(new Event('input'))});
 assert.equal(await b.evaluate(()=>document.querySelector('#remoteSound').volume),.4);
 await b.click('#deafen');assert.equal(await b.evaluate(()=>document.querySelector('#remoteMic').muted),true);
 await a.click('#share');await b.waitForFunction(()=>!document.querySelector('#stage').classList.contains('has-video'));
 await b.click('#share');await a.waitForFunction(()=>document.querySelector('#remoteVideo').videoWidth>0&&document.querySelector('#stage').classList.contains('has-video'));
 await a.click('#leave');await b.waitForFunction(()=>document.querySelector('#connection').textContent.includes('Offline'));
 assert.deepEqual(errors,[]);
 console.log('PASS: invite, approval, native RTC, both mics, both screen directions, audio indicator, volume, mute, disconnect');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
