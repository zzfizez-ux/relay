// Öffentlich sichtbare Client-Konfiguration – keine geheimen Schlüssel eintragen.
// null = kostenloser öffentlicher PeerJS-Cloud-Signalingdienst (Test/kleine private Räume).
window.RELAY_CONFIG = {
  signaling: null,
  // Eigener PeerServer über HTTPS: {host:"signal.example.org", port:443, path:"/relay", secure:true, key:"relay"},
  iceServers: [{urls:"stun:stun.l.google.com:19302"}, {urls:"stun:stun1.l.google.com:19302"}]
};
