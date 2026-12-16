const {PeerServer}=require('peer');
const fs=require('node:fs');
const {PORT=9000,TLS_KEY,TLS_CERT,BEHIND_PROXY}=process.env;
const options={port:Number(PORT),path:'/relay',key:'relay',allow_discovery:false,proxied:BEHIND_PROXY==='1'};
if(TLS_KEY&&TLS_CERT)options.ssl={key:fs.readFileSync(TLS_KEY),cert:fs.readFileSync(TLS_CERT)};
PeerServer(options);
console.log('Relay signaling ready on port '+PORT);
