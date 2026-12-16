# Relay — Private Screenrooms

Eine eigenständige deutschsprachige 1:1-WebRTC-App mit dunklem Design. Keine Registrierung in Relay, keine öffentliche Raumliste, kein Build nötig. Der Gastgeber erstellt einen zufälligen Einladungslink und muss einen Gast aktiv zulassen.

## 1. In wenigen Minuten auf GitHub Pages

1. Erstelle auf GitHub ein neues **öffentliches** Repository, z.B. `relay`. (GitHub Free unterstützt Pages für öffentliche Repositories.)
2. Entpacke die ZIP-Datei. Lade aus dem Projektordner **index.html, style.css, app.js, config.js und .nojekyll** direkt in die Wurzel des Repositorys hoch, nicht in einen Unterordner. Die übrigen Dateien sind Anleitung, optionale Serverdateien und Tests; für Pages nicht erforderlich.
3. Gehe im Repository zu **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
4. Wähle **main** und **/(root)** und speichere. Warte auf die Veröffentlichung. Aktiviere HTTPS, sofern GitHub es nicht schon erzwingt.
5. Öffne die dort angezeigte Website, typischerweise `https://DEIN-NAME.github.io/relay/`.

**Für einen ersten Test musst du nichts in config.js ändern.** Die App lädt eine fest gewählte PeerJS-Version (1.5.5) aus dem jsDelivr-CDN und benutzt den öffentlichen PeerJS-Cloud-Signalingdienst. Internetzugriff auf beide Dienste ist erforderlich. Dieser kostenlose Dienst ist nicht mit einer Verfügbarkeitsgarantie verbunden.

## 2. Einen Call starten

1. Öffne die Website am besten in Chrome oder Edge auf einem PC.
2. Drücke „Raum erstellen“ und warte, bis „Wartet auf Gast“ angezeigt wird.
3. Kopiere die Einladung und sende sie privat an die gewünschte Person. Diese öffnet den Link und klickt auf „Raum beitreten“.
4. Bestätige die Anfrage nur, wenn du den Gast erwartest. Der Raum ist für maximal zwei Personen ausgelegt.
5. Sobald „Verbunden“ angezeigt wird, können beide über „Mikrofon an“ sprechen. Der Browser fragt nach Erlaubnis.
6. Stelle rechts Auflösung (720p–4K), 30/60 FPS und maximale Videobitrate ein. Aktiviere bei Bedarf „Stream-Sound“.
7. Klicke „Bildschirm teilen“. Wähle bewusst den Tab, das Fenster oder den Bildschirm. **Aktiviere im Browser-Freigabedialog zusätzlich die Option zum Teilen des Tons**, falls angezeigt.
8. Der Gast sieht automatisch das Bild. Falls der Browser automatisches Abspielen verhindert, klickt er auf „Wiedergabe starten“. Stream- und Sprachlautstärke lassen sich separat regeln, ebenso Vollbild und Stummschaltung der Wiedergabe.
9. „Stream stoppen“ beendet die Aufnahme; „Raum verlassen“ stoppt sämtliche lokalen Tracks. Für einen neuen Call erstellt ihr einen neuen Raum.

Beide können gleichzeitig sprechen und jeweils einen Bildschirm teilen. Bei beidseitigem Teilen wird der empfangene Stream groß angezeigt, der eigene als kleine stumme Vorschau. Die Bildschirm- und Sprachtonspuren sind separat. Ohne Mikrofonfreigabe wird kein Mikrofonton gesendet.

### Empfohlene Qualitätsziele

| Auflösung | FPS | Maximale Videobitrate |
|---|---:|---:|
| 720p | 30–60 | 4–6 Mbit/s |
| 1080p | 60 | 8–12 Mbit/s |
| 1440p | 60 | 15–25 Mbit/s |
| 2160p | 60 | 30–50 Mbit/s |

Die Regler sind **Obergrenzen/Ziele**, keine garantierten Werte. Die App fordert die gewünschte Capture-Größe an, setzt Capture-Grenzen und verwendet WebRTC-Senderparameter. Browser, GPU, Encoder, Quellauflösung, Upload und Netzbedingungen bestimmen die tatsächliche Qualität. 4K auf einem kleineren Bildschirm erzeugt keine zusätzliche Bildschärfe. Die angezeigten FPS, Auflösung und Bitrate stammen aus WebRTC-Statistiken; bei beidseitigem Teilen wird der Empfang angezeigt. RTT ist die Netzwerk-Rundlaufzeit und nicht die vollständige Bildverzögerung. Stereo wird bei der Aufnahme bevorzugt, aber die Audioquelle und Codec-Aushandlung bestimmen das tatsächliche Format.

## 3. Wie das Netzwerk funktioniert

- GitHub Pages liefert ausschließlich HTML, CSS und JavaScript.
- PeerJS Cloud findet die beiden Browser und vermittelt einen verschlüsselten WebRTC-Datenkanal. Über diesen Kanal handeln die Browser ihre zweite native WebRTC-Verbindung aus.
- Die zweite Verbindung überträgt drei vorab vereinbarte Medien-Tracks in beide Richtungen: Mikrofon, Bildschirmvideo und Bildschirmton. Dadurch kann die Übertragung während des Calls ein- und ausgeschaltet werden, ohne einen neuen Raum zu benötigen.
- STUN hilft, die erreichbare Netzwerkadresse zu ermitteln. Die Konfiguration enthält öffentliche Google-STUN-Endpunkte. Wenn direkte Verbindungen nicht zustande kommen, kann TURN Daten verschlüsselt weiterleiten.
- Weder GitHub Pages noch der Signaling-Dienst speichert über diese App das Video. Der öffentliche Dienst, CDN, STUN/TURN können allerdings normale Verbindungsmetadaten und IP-Adressen sehen. Direkte Verbindungen können IP-Adressen gegenüber dem Gesprächspartner offenlegen.

### Eigener Signaling-Server (optional)

Der mitgelieferte Ordner `signaling/` enthält einen kleinen Node.js-PeerServer. Er kann auf einem vorhandenen Server mit WebSocket-Unterstützung betrieben werden. Kosten hängen vom Hoster ab. GitHub Pages kann diesen Server **nicht** ausführen.

```bash
cd signaling
npm install
npm start
```

Der Server lauscht standardmäßig auf Port 9000. Für eine lokale Entwicklung auf demselben PC kannst du die Client-Konfiguration ändern:

```js
signaling: { host: "localhost", port: 9000, path: "/relay", secure: false, key: "relay" },
```

Für die GitHub-Pages-Website muss der Signaling-Server öffentlich erreichbar sein, über **HTTPS/WSS** (ein unverschlüsselter WebSocket wird auf HTTPS-Seiten blockiert). Verwende einen eigenen Domainnamen und vorhandenen TLS-Reverse-Proxy mit WebSocket-Unterstützung. Start des Servers hinter dem Proxy:

```bash
BEHIND_PROXY=1 PORT=9000 npm start
```

Beispiel für einen Caddy-Reverse-Proxy auf demselben Server:

```caddy
signal.example.org {
    reverse_proxy 127.0.0.1:9000
}
```

Setze dann in `config.js`:

```js
signaling: { host: "signal.example.org", port: 443, path: "/relay", secure: true, key: "relay" },
```

Ersetze example.org durch deine Domain. Proxy-Konfiguration, TLS und Firewall müssen auf deinem Server eingerichtet sein; der PeerServer-Port sollte nicht direkt öffentlich erreichbar sein, wenn er hinter einem Proxy läuft. Der PeerServer-Key ist keine geheime Zugangskontrolle: Für öffentliche Produktion sind zusätzliche serverseitige Authentifizierung, Quoten und Missbrauchsschutz empfehlenswert.

### STUN / TURN einrichten

STUN ist bereits voreingestellt. Teste zunächst ohne TURN. Falls Anrufe zwischen verschiedenen Netzen hängen bleiben, nutze einen TURN-Dienst oder einen selbst betriebenen coturn-Server.

In „Verbindung konfigurieren“ trägst du **vor** Raum-Erstellung/Beitritt die vom TURN-Betreiber erhaltenen Daten ein (bei Bedarf auf beiden Geräten):

- URL, z.B. `turn:turn.example.org:3478` oder `turns:turn.example.org:5349?transport=tcp`
- Benutzername
- Passwort bzw. zeitlich begrenztes Credential

Die Daten bleiben in dieser Browsersitzung und werden sowohl der Signaling-Datenverbindung als auch der Medienverbindung zur Verfügung gestellt. Sie werden nicht in LocalStorage geschrieben und nicht im Repository gespeichert. Verwende **niemals dauerhafte TURN-Passwörter oder API-Geheimnisse in config.js**, da GitHub Pages allen Besuchern den Quellcode ausliefert. Für eine automatisierte Produktionslösung brauchst du einen eigenen authentifizierten Endpunkt für kurzlebige TURN-Zugangsdaten.

TURN überträgt im ungünstigsten Fall den ganzen Stream. Das kann bei 4K viel Traffic verursachen. Kostenloser direkter Betrieb ist möglich, kostenlose TURN-Kapazität ist nicht garantiert. Ein öffentlicher Testserver ist keine dauerhafte Produktionslösung.

### Privatsphäre und Grenzen

- Einladungslink enthält ein zufälliges Geheimnis im URL-Fragment; der Link allein reicht nicht aus, da der Gastgeber bestätigen muss. Teile ihn nur privat und bestätige nur erwartete Beitritte.
- WebRTC verschlüsselt die Medien auf dem Transportweg. Das ist keine auditierte Identitätsprüfung und schützt nicht vor einem kompromittierten Signaling-Dienst, CDN oder Browser. Es gibt keine Konten, keine serverseitige Nutzerverwaltung und keinen Passwortspeicher.
- Schließe vor der Bildschirmfreigabe private Tabs und Benachrichtigungen. Andere Personen könnten außerhalb dieser App aufnehmen.
- Nicht jede Kombination aus Browser, Betriebssystem und Freigabequelle bietet Systemton. Browser-Tab mit aktiviertem Tab-Ton ist in Chromium häufig die zuverlässigste Wahl. DRM-geschützte Inhalte können schwarz bzw. ohne Ton erscheinen. Die App umgeht solche Beschränkungen nicht.
- Mobilgeräte können je nach Browser Streams anschauen, Bildschirmaufnahme ist dort eingeschränkt.
- Bei einer länger unterbrochenen Verbindung wird der Call beendet. Starte dann einen neuen Raum. Es gibt keinen garantierten automatischen Wiederbeitritt.
- Öffentlich zugängliche Website, private Sitzung; keine fertige kommerzielle Infrastruktur.

## 4. Lokal testen / Quellcode

```bash
python3 -m http.server 8765
```

Dann `http://localhost:8765` öffnen (localhost gilt als sicherer Kontext). Für Zugriff von einem anderen Gerät verwende HTTPS. Dateien direkt per file:// zu öffnen ist nicht empfohlen.

`tests/smoke.cjs` ist ein Playwright-Test mit lokalem Signaling-Testdouble und simulierter Bildschirmquelle, aber echten Browser-WebRTC-Verbindungen. Auf einem System mit Node.js, Playwright und Chromium:

```bash
npm install --no-save playwright
# in zweitem Terminal: python3 -m http.server 8765
CHROMIUM=/pfad/zu/chromium node tests/smoke.cjs
```

Die reale Auswahl des Bildschirms, Kompatibilität, öffentlicher PeerJS-Dienst, TURN und erreichbare 4K-Qualität müssen zusätzlich mit zwei echten Geräten geprüft werden.

## Dokumentation

- GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- PeerJS: https://peerjs.com/client/api/peer und https://peerjs.com/server/getting-started
- Screen Capture: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia
- WebRTC-Senderparameter: https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters
- coturn: https://github.com/coturn/coturn
