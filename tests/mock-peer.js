// Test double: local BroadcastChannel replaces PeerJS's data signaling.
// Native RTCPeerConnection, actual audio/video tracks and WebRTC remain in use.
class Events{
 constructor(){this.handlers={}}
 on(type,fn){(this.handlers[type]??=[]).push(fn)}
 fire(type,msg){for(const fn of this.handlers[type]||[])fn(msg)}
}
class Link extends Events{
 constructor(owner,remote,token){super();this.owner=owner;this.peer=remote;this.token=token;this.open=false}
 send(data){this.owner.post(this.peer,{type:'data',token:this.token,data})}
 close(){if(!this.open)return;this.open=false;this.owner.post(this.peer,{type:'close',token:this.token});this.fire('close')}
}
window.Peer=class Peer extends Events{
 constructor(id,opts){super();this.id=typeof id==="string"?id:crypto.randomUUID();this.connections=new Map();this.bus=new BroadcastChannel('relay-test');this.bus.onmessage=e=>this.receive(e.data);setTimeout(()=>this.fire('open',this.id),0)}
 post(to,body){this.bus.postMessage({to,from:this.id,...body})}
 connect(id){const token=crypto.randomUUID(),c=new Link(this,id,token);this.connections.set(token,c);this.post(id,{type:'connect',token});return c}
 receive(m){if(m.to!==this.id)return;let c=this.connections.get(m.token);
 if(m.type==='connect'){c=new Link(this,m.from,m.token);this.connections.set(m.token,c);this.fire('connection',c);c.open=true;c.fire('open');this.post(m.from,{type:'open',token:m.token});return}
 if(!c)return;
 if(m.type==='open'){c.open=true;c.fire('open')}
 if(m.type==='data')c.fire('data',m.data)
 if(m.type==='close'){c.open=false;c.fire('close')}
 }
 destroy(){for(const c of this.connections.values())c.close();this.bus.close()}
};
