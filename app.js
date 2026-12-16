"use strict";
const $=id=>document.getElementById(id);
const ui={}; for(const id of ['start','copy','leave','mic','share','deafen','fullscreen','play','approval','accept','reject','stage','placeholder','stageTitle','stageText','localPreview','localVideo','remoteVideo','remoteMic','remoteSound','notice','streamInfo','liveLabel','liveType','connection','navDot','callDot','callTitle','elapsed','selfMic','selfIcon','guestStatus','otherPerson','count','resolution','bitrate','bitrateValue','fps','captureAudio','streamVolume','voiceVolume','streamVolumeValue','voiceVolumeValue','statRes','statFps','statBitrate','statRtt','statRoute','statsDot','statsHint','turnUrl','turnUser','turnPass'])ui[id]=$(id);
let peer=null,channel=null,pending=null,pc=null,host=false,room=null,secret=null,authorized=false,active=false,busy=false,epoch=0;
let micStream=null,screenStream=null,remoteSharing=false,remoteHasAudio=false,muted=false,fps=60,joinedAt=0,senders={},candidates=[],remoteReady=false,lastStats=null,joinTimer=null,requestTimer=null;
let incomingVideo=null,localTaking=false,micTaking=false,qualityQueue=Promise.resolve();
const invite=new URLSearchParams(location.hash.slice(1));
const inviteRoom=invite.get('room'),inviteSecret=invite.get('key');
const validInvite=/^relay-[a-f0-9]{32}$/.test(inviteRoom||'')&&/^[a-f0-9]{48}$/.test(inviteSecret||'');
const rand=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
function note(msg,error=false){ui.notice.textContent=msg;ui.notice.classList.toggle('error',error)}
function status(text,on=false){ui.connection.lastElementChild.textContent=text;for(const e of [ui.connection.firstElementChild,ui.navDot,ui.callDot])e.classList.toggle('online',on)}
function label(btn,text){btn.lastElementChild.textContent=text}
function shareLink(){const u=new URL(location.href);u.hash=new URLSearchParams({room,key:secret});return u.href}
function config(){
 const base=window.RELAY_CONFIG||{}, iceServers=[...(base.iceServers||[])];
 const url=ui.turnUrl.value.trim();
 if(url){if(!/^turns?:[^\s]+$/i.test(url))throw Error('Ungültige TURN-URL.');iceServers.push({urls:url,username:ui.turnUser.value,credential:ui.turnPass.value})}
 return {peerOptions:{...(base.signaling||{}),config:{iceServers}},rtc:{iceServers,bundlePolicy:'max-bundle'}};
}
let rtcConfig;
function render(){
 ui.start.disabled=busy||!!peer;ui.copy.disabled=!host||!peer||busy;ui.leave.disabled=!peer; $("leaveMobile").disabled=!peer;
 for(const e of [ui.turnUrl,ui.turnUser,ui.turnPass])e.disabled=!!peer;
 ui.mic.disabled=!active||micTaking;ui.share.disabled=!active||localTaking;ui.deafen.disabled=!active;
 ui.mic.classList.toggle('is-on',!!micStream);ui.share.classList.toggle('is-on',!!screenStream);ui.deafen.classList.toggle('is-on',muted);
 label(ui.mic,micStream?'Mikrofon aus':'Mikrofon an');label(ui.share,screenStream?'Stream stoppen':'Bildschirm teilen');label(ui.deafen,muted?'Ton an':'Ton aus');
 ui.selfMic.textContent=micStream?'Mikrofon an':'Mikrofon aus';ui.selfIcon.textContent=micStream?'●':'○';
 ui.count.textContent=active?'2 / 2':'1 / 2';ui.guestStatus.textContent=active?'Verbunden':authorized?'Verbindet …':'Nicht verbunden';
 ui.otherPerson.querySelector('.avatar').textContent=active?'G':'?';
 const showingRemote=remoteSharing&&!!incomingVideo;const showingLocal=!!screenStream;
 ui.stage.classList.toggle('has-video',showingRemote||showingLocal);
 const main=showingRemote?incomingVideo:showingLocal?screenStream:null;
 if(ui.remoteVideo.srcObject!==main){ui.remoteVideo.srcObject=main;ui.remoteVideo.muted=true;if(main)playMedia(ui.remoteVideo)}
 ui.placeholder.hidden=showingRemote||showingLocal;ui.liveLabel.hidden=!main;ui.liveType.textContent=showingRemote?'Gast':'Du';
 ui.localPreview.hidden=!(showingRemote&&showingLocal);ui.fullscreen.disabled=!main;
 ui.streamInfo.textContent=showingRemote?(remoteHasAudio?'Gast · mit Stream-Sound':'Gast · ohne Stream-Sound'):showingLocal?(screenStream.getAudioTracks().length?'Dein Stream · mit Sound':'Dein Stream · ohne Sound'):'Kein Stream aktiv';
 if(active&&!main){ui.stageTitle.textContent='Bereit zum Teilen.';ui.stageText.textContent='Du kannst jetzt sprechen oder deinen Bildschirm freigeben.'}
 else if(peer&&!main){ui.stageTitle.textContent=host?'Warte auf deinen Gast.':'Verbindung wird aufgebaut …';ui.stageText.textContent=host?'Kopiere den Einladungslink und sende ihn nur an die gewünschte Person.':'Der Raumersteller muss deinen Beitritt bestätigen.'}
 else if(!main){ui.stageTitle.textContent=validInvite?'Du wurdest eingeladen.':'Dein gemeinsamer Bildschirm.';ui.stageText.textContent=validInvite?'Tritt dem privaten Raum bei. Mikrofon und Freigabe bleiben zunächst aus.':'Erstelle einen privaten Raum und lade eine Person ein.'}
 ui.start.hidden=!!peer;ui.start.textContent=validInvite?'Raum beitreten':'＋ Raum erstellen';
 ui.callTitle.textContent=active?'Sprachverbindung aktiv':peer?'Verbindung wird aufgebaut':'Bereit zum Anrufen';
 ui.captureAudio.disabled=!!screenStream||localTaking;
 if(!active)ui.elapsed.textContent='Noch nicht verbunden';
}
function playMedia(el){if(!el.srcObject)return;el.play().catch(()=>{ui.play.hidden=false})}
ui.play.onclick=()=>{ui.play.hidden=true;[ui.remoteVideo,ui.remoteMic,ui.remoteSound].forEach(playMedia)};
function safeSend(msg){if(channel?.open){try{channel.send(msg)}catch(e){note('Signaling-Fehler: '+e.message,true)}}}
function clearTimers(){clearTimeout(joinTimer);clearTimeout(requestTimer);joinTimer=requestTimer=null}
function shutdown(message='Raum verlassen.',error=false){
 epoch++;clearTimers();if(ui.approval.open)ui.approval.close();
 const p=peer,c=channel,q=pending,r=pc;peer=channel=pending=pc=null;
 active=authorized=busy=false;joinedAt=0;senders={};candidates=[];remoteReady=false;lastStats=null;localTaking=micTaking=false;
 for(const stream of [micStream,screenStream])stream?.getTracks().forEach(t=>t.stop());
 micStream=screenStream=null;remoteSharing=remoteHasAudio=false;incomingVideo=null;muted=false;
 for(const e of [ui.remoteMic,ui.remoteSound,ui.remoteVideo,ui.localVideo])e.srcObject=null;
 try{r?.close()}catch{}try{c?.close()}catch{}try{q?.close()}catch{}try{p?.destroy()}catch{}
 ui.play.hidden=true;status('Offline');resetStats();updateVolumes();render();note(message,error);
}
function rejectPending(message='Beitrittsanfrage abgelehnt.'){
 const p=pending;pending=null;clearTimeout(requestTimer);if(ui.approval.open)ui.approval.close();if(p){try{p.send({type:'reject'});setTimeout(()=>p.close(),250)}catch{p.close()}}
 note(message);
}
function bindCandidate(c){
 if(!host||channel||pending){c.on('open',()=>{c.send({type:'reject'});setTimeout(()=>c.close(),250)});return}
 pending=c;let verified=false;
 requestTimer=setTimeout(()=>{if(pending===c)rejectPending('Beitrittsanfrage abgelaufen.')},45000);
 c.on('data',msg=>{
  if(pending!==c||verified)return;
  if(msg?.type!=='hello'||msg.key!==secret){rejectPending('Ungültiger Einladungslink.');return}
  verified=true;ui.approval.showModal();note('Ein Gast wartet auf deine Bestätigung.');
 });
 c.on('close',()=>{if(pending===c){pending=null;clearTimeout(requestTimer);if(ui.approval.open)ui.approval.close();note('Gast hat die Anfrage beendet.')}});
 c.on('error',()=>{if(pending===c)rejectPending('Beitrittsanfrage fehlgeschlagen.')});
}
ui.reject.onclick=()=>rejectPending();
ui.approval.addEventListener('cancel',e=>{e.preventDefault();rejectPending()});
ui.accept.onclick=async()=>{
 if(!pending?.open)return;
 const c=pending;pending=null;clearTimeout(requestTimer);ui.approval.close();authorized=true;
 bindSession(c);safeSend({type:'accept'});await createMedia(true).catch(failMedia);
};
function bindSession(c){
 channel=c;
 c.on('data',msg=>{if(channel!==c)return;handleSignal(msg).catch(failMedia)});
 c.on('close',()=>{if(channel===c)shutdown('Die Verbindung wurde beendet.')});
 c.on('error',e=>{if(channel===c)shutdown('Verbindungsfehler: '+e.message,true)});
}
async function start(){
 if(peer||busy)return;
 if(!isSecureContext||!window.RTCPeerConnection){note('Bitte HTTPS oder localhost mit WebRTC-fähigem Browser öffnen.',true);return}
 if(!window.Peer){note('PeerJS konnte nicht geladen werden. Internetverbindung oder CDN prüfen.',true);return}
 host=!validInvite;room=host?'relay-'+rand(16):inviteRoom;secret=host?rand(24):inviteSecret;
 busy=true;status('Verbindet …');render();const session=++epoch;
 try{
  const c=config();rtcConfig=c.rtc;
  const p=host?new Peer(room,c.peerOptions):new Peer(c.peerOptions);peer=p;render();
  joinTimer=setTimeout(()=>{if(epoch===session&&!active)shutdown('Zeitlimit erreicht. Bitte Verbindung und TURN prüfen.',true)},host?20000:75000);
  p.on('connection',bindCandidate);p.on('call',call=>call.close());
  p.on('open',()=>{
   if(peer!==p)return;busy=false;
   if(host){clearTimeout(joinTimer);status('Wartet auf Gast');note('Raum erstellt. Einladungslink kopieren und an deinen Gast senden.');render()}
   else{
    status('Beitritt …');const c=p.connect(room,{reliable:true,serialization:'json'});bindSession(c);
    c.on('open',()=>{if(channel===c)safeSend({type:'hello',key:secret})});
    note('Warte auf Bestätigung des Raumerstellers.');render();
   }
  });
  p.on('error',e=>{if(peer===p)shutdown('Signaling: '+e.message+'. Prüfe Link, Internet und ggf. TURN.',true)});
  p.on('disconnected',()=>{if(peer===p)note('Signaling-Server getrennt. Bestehende Medien können weiterlaufen.',true)});
 }catch(e){shutdown(e.message,true)}
}
function failMedia(e){console.error(e);shutdown('WebRTC-Fehler: '+e.message,true)}
async function createMedia(isHost){
 if(pc)return;
 const r=new RTCPeerConnection(rtcConfig);pc=r;
 r.onicecandidate=e=>{if(pc===r&&e.candidate)safeSend({type:'ice',candidate:e.candidate.toJSON()})};
 r.ontrack=e=>{
  if(pc!==r)return;
  const i=r.getTransceivers().indexOf(e.transceiver),stream=new MediaStream([e.track]);
  if(i===0){ui.remoteMic.srcObject=stream;playMedia(ui.remoteMic)}
  if(i===1){incomingVideo=stream;render()}
  if(i===2){ui.remoteSound.srcObject=stream;playMedia(ui.remoteSound)}
 };
 r.onconnectionstatechange=()=>{
  if(pc!==r)return;
  if(r.connectionState==='connected'){active=true;joinedAt ||= Date.now();clearTimeout(joinTimer);status('Verbunden',true);note('Verbunden. Aktiviere dein Mikrofon oder teile einen Bildschirm.');render()}
  if(r.connectionState==='disconnected'){status('Unterbrochen');note('Verbindung kurzzeitig unterbrochen …',true);setTimeout(()=>{if(pc===r&&r.connectionState==='disconnected')shutdown('Verbindung unterbrochen. Bitte neu beitreten.',true)},12000)}
  if(r.connectionState==='failed'||r.connectionState==='closed')shutdown('Medienverbindung fehlgeschlagen oder beendet. Prüfe TURN.',true);
 };
 if(isHost){
  for(const kind of ['audio','video','audio'])r.addTransceiver(kind,{direction:'sendrecv'});
  setSenders(r);await r.setLocalDescription(await r.createOffer());safeSend({type:'offer',sdp:r.localDescription.toJSON()});
 }
}
function setSenders(r){const t=r.getTransceivers();senders={mic:t[0].sender,video:t[1].sender,sound:t[2].sender}}
async function flushIce(){remoteReady=true;for(const c of candidates.splice(0))await pc.addIceCandidate(c)}
let signalingQueue=Promise.resolve();
function handleSignal(msg){
 const current=epoch;
 signalingQueue=signalingQueue.catch(()=>{}).then(async()=>{
  if(epoch!==current||!msg||typeof msg!=='object')return;
  if(msg.type==='reject'){shutdown('Beitritt abgelehnt oder Raum bereits voll.',true);return}
  if(!host&&msg.type==='accept'&&!authorized){authorized=true;await createMedia(false);render();return}
  if(!authorized||!pc)return;
  if(msg.type==='offer'&&!host&&!remoteReady){
   await pc.setRemoteDescription(msg.sdp);setSenders(pc);for(const t of pc.getTransceivers())t.direction='sendrecv';await flushIce();
   await pc.setLocalDescription(await pc.createAnswer());safeSend({type:'answer',sdp:pc.localDescription.toJSON()});
  }else if(msg.type==='answer'&&host&&!remoteReady){await pc.setRemoteDescription(msg.sdp);await flushIce()}
  else if(msg.type==='ice'){if(remoteReady)await pc.addIceCandidate(msg.candidate);else candidates.push(msg.candidate)}
  else if(msg.type==='screen'){remoteSharing=msg.on===true;remoteHasAudio=remoteSharing&&msg.audio===true;render()}
  else if(msg.type==='leave')shutdown('Dein Gast hat den Raum verlassen.');
 });return signalingQueue;
}
ui.start.onclick=start;
ui.leave.onclick=$('leaveMobile').onclick=()=>{safeSend({type:'leave'});shutdown()};
ui.copy.onclick=async()=>{try{await navigator.clipboard.writeText(shareLink());note('Einladungslink kopiert. Teile ihn nur mit deiner gewünschten Person.')}catch{prompt('Einladungslink kopieren:',shareLink())}};
ui.mic.onclick=async()=>{
 if(!active||micTaking)return;
 if(micStream){const old=micStream;micStream=null;old.getTracks().forEach(t=>t.stop());try{await senders.mic.replaceTrack(null)}catch{}render();return}
 const gen=epoch;micTaking=true;render();
 let stream;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(epoch!==gen||!active){stream.getTracks().forEach(t=>t.stop());return}
  const track=stream.getAudioTracks()[0];await senders.mic.replaceTrack(track);if(epoch!==gen){track.stop();return}
  micStream=stream;track.onended=()=>{if(micStream===stream){micStream=null;senders.mic?.replaceTrack(null).catch(()=>{});render()}};
  note('Mikrofon aktiv.');
 }catch(e){stream?.getTracks().forEach(t=>t.stop());if(epoch===gen)note('Mikrofon nicht verfügbar: '+e.message,true)}
 finally{if(epoch===gen){micTaking=false;render()}}
};
async function endScreen(){
 const stream=screenStream;if(!stream)return;const gen=epoch;localTaking=true;screenStream=null;render();stream.getTracks().forEach(t=>t.stop());ui.localVideo.srcObject=null;
 safeSend({type:'screen',on:false});const v=senders.video,a=senders.sound;
 await Promise.allSettled([v?.replaceTrack(null),a?.replaceTrack(null)]);if(epoch===gen){localTaking=false;render();note('Bildschirmfreigabe beendet.')}
}
function target(){const h=Number(ui.resolution.value);return {width:Math.round(h*16/9),height:h,frameRate:fps,bitrate:Number(ui.bitrate.value)*1e6}}
async function tune(){
 const stream=screenStream,sender=senders.video,sound=senders.sound;if(!stream||!sender)return;
 const t=target(),track=stream.getVideoTracks()[0];
 let warnings=[];
 try{await track.applyConstraints({width:{max:t.width},height:{max:t.height},frameRate:{max:t.frameRate}})}catch(e){warnings.push('Auflösung/Bildrate')}
 if(screenStream!==stream)return;
 try{const p=sender.getParameters();if(!p.encodings?.length)throw Error('Keine Encodings');for(const enc of p.encodings){enc.maxBitrate=t.bitrate;enc.maxFramerate=t.frameRate}p.degradationPreference='maintain-resolution';await sender.setParameters(p)}catch(e){try{const p=sender.getParameters();for(const enc of p.encodings||[]){enc.maxBitrate=t.bitrate;enc.maxFramerate=t.frameRate}await sender.setParameters(p)}catch{warnings.push('Videobitrate')}}
 if(stream.getAudioTracks().length&&sound){try{const p=sound.getParameters();for(const e of p.encodings||[])e.maxBitrate=256000;await sound.setParameters(p)}catch{}}
 if(warnings.length)note('Browser konnte nicht alle Qualitätsgrenzen setzen: '+warnings.join(', '),true)
}
function queueTune(){qualityQueue=qualityQueue.catch(()=>{}).then(tune);return qualityQueue}
ui.share.onclick=async()=>{
 if(!active||localTaking)return;if(screenStream){await endScreen();return}
 if(!navigator.mediaDevices?.getDisplayMedia){note('Bildschirmfreigabe wird in diesem Browser nicht unterstützt.',true);return}
 const gen=epoch,t=target();localTaking=true;render();let stream;
 try{
  stream=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:t.width},height:{ideal:t.height},frameRate:{ideal:t.frameRate}},audio:ui.captureAudio.checked?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2}}:false,systemAudio:ui.captureAudio.checked?'include':'exclude',selfBrowserSurface:'exclude'});
  if(epoch!==gen||!active){stream.getTracks().forEach(t=>t.stop());return}
  const video=stream.getVideoTracks()[0],audio=stream.getAudioTracks()[0];video.contentHint=fps===60?'motion':'detail';if(audio)audio.contentHint='music';
  await senders.video.replaceTrack(video);await senders.sound.replaceTrack(audio||null);
  if(epoch!==gen){stream.getTracks().forEach(t=>t.stop());return}
  screenStream=stream;ui.localVideo.srcObject=stream;playMedia(ui.localVideo);video.onended=()=>{if(screenStream===stream)endScreen()};
  if(audio)audio.onended=()=>{if(screenStream===stream){safeSend({type:'screen',on:true,audio:false});note('Die Audioquelle wurde beendet.')}};
  safeSend({type:'screen',on:true,audio:!!audio});note(ui.captureAudio.checked&&!audio?'Bildschirm aktiv, aber keine Audioquelle erhalten. Im Browser-Freigabedialog Ton aktivieren.':'Bildschirmfreigabe aktiv.',ui.captureAudio.checked&&!audio);
  await queueTune();
 }catch(e){stream?.getTracks().forEach(t=>t.stop());if(epoch===gen){screenStream=null;await Promise.allSettled([senders.video?.replaceTrack(null),senders.sound?.replaceTrack(null)]);note('Freigabe nicht gestartet: '+e.message,true)}}
 finally{if(epoch===gen){localTaking=false;render()}}
};
ui.resolution.onchange=()=>queueTune();
ui.bitrate.oninput=()=>{ui.bitrateValue.value=ui.bitrate.value+' Mbit/s'};
ui.bitrate.onchange=()=>queueTune();
ui.fps.onclick=e=>{const b=e.target.closest('button[data-fps]');if(!b)return;fps=Number(b.dataset.fps);for(const item of ui.fps.children){item.classList.toggle('active',item===b);item.setAttribute('aria-pressed',String(item===b))}queueTune()};
function updateVolumes(){for(const [slider,audio,out] of [[ui.voiceVolume,ui.remoteMic,ui.voiceVolumeValue],[ui.streamVolume,ui.remoteSound,ui.streamVolumeValue]]){audio.volume=Number(slider.value)/100;audio.muted=muted;out.value=slider.value+'%'}}
ui.voiceVolume.oninput=ui.streamVolume.oninput=updateVolumes;
ui.deafen.onclick=()=>{muted=!muted;updateVolumes();render()};
ui.fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await ui.stage.requestFullscreen()}catch(e){note('Vollbild nicht verfügbar: '+e.message,true)}};
function resetStats(){for(const k of ['statRes','statFps','statBitrate','statRtt','statRoute'])ui[k].textContent='–';ui.statsDot.style.color='';ui.statsHint.textContent='Werte werden während des Calls gemessen.'}
let statsRunning=false;
async function stats(){
 if(!pc||!active||statsRunning)return;
 const r=pc;statsRunning=true;
 try{
  const report=await r.getStats();if(pc!==r)return;
  let pair,video,transport;const direction=remoteSharing?'inbound-rtp':screenStream?'outbound-rtp':null;
  report.forEach(s=>{if(s.type==='transport'&&s.selectedCandidatePairId)transport=s;if(s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded')pair=s;if(s.type===direction&&(s.kind==='video'||s.mediaType==='video'))video=s});
  if(transport)pair=report.get(transport.selectedCandidatePairId)||pair;
  if(pair){ui.statRtt.textContent=pair.currentRoundTripTime!=null?Math.round(pair.currentRoundTripTime*1000)+' ms':'–';const l=report.get(pair.localCandidateId),h=report.get(pair.remoteCandidateId);ui.statRoute.textContent=l?.candidateType==='relay'||h?.candidateType==='relay'?'TURN-Relay':'Direkt (ICE)';ui.statsDot.style.color='#a6f3ce'}
  if(video){
   const bytes=video.bytesReceived??video.bytesSent;const key=direction+video.id;
   const rate=lastStats?.key===key&&video.timestamp>lastStats.time&&bytes>=lastStats.bytes?(bytes-lastStats.bytes)*8/(video.timestamp-lastStats.time)/1000:null;
   ui.statBitrate.textContent=rate!=null?rate.toFixed(2)+' Mbit/s':'–';ui.statRes.textContent=video.frameWidth&&video.frameHeight?video.frameWidth+' × '+video.frameHeight:'–';ui.statFps.textContent=video.framesPerSecond!=null?Math.round(video.framesPerSecond)+' FPS':'–';lastStats={key,time:video.timestamp,bytes};ui.statsHint.textContent=direction==='inbound-rtp'?'Empfangene Bildschirmübertragung':'Gesendete Bildschirmübertragung';
  } else{lastStats=null;for(const k of ['statRes','statFps','statBitrate'])ui[k].textContent='–';ui.statsHint.textContent='Kein Bildschirmstream aktiv.'}
 }catch(e){console.debug(e)}finally{statsRunning=false}
}
setInterval(()=>{if(active&&joinedAt){const seconds=Math.floor((Date.now()-joinedAt)/1000);ui.elapsed.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' · im Call'}stats()},1000);
window.addEventListener('pagehide',()=>{safeSend({type:'leave'});for(const s of [micStream,screenStream])s?.getTracks().forEach(t=>t.stop());pc?.close();peer?.destroy()});
if(inviteRoom&&!validInvite)note('Der Einladungslink ist ungültig. Du kannst einen neuen Raum erstellen.',true);
updateVolumes();render();status('Offline');
