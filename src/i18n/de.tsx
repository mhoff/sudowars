import type { House } from '../engine/layout';
import type { Messages } from './en';

const count = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;

const IN_HOUSE: Record<House['kind'], string> = {
  row: 'in dieser Zeile', column: 'in dieser Spalte', box: 'in diesem Block', region: 'in diesem Gebiet', diagonal: 'in dieser Diagonale', window: 'in diesem Fenster',
};
const SAME_HOUSE: Record<House['kind'], string> = {
  row: 'in derselben Zeile', column: 'in derselben Spalte', box: 'im selben Block', region: 'im selben Gebiet', diagonal: 'auf derselben Diagonale', window: 'im selben Fenster',
};
const cells = (n: number) => (n === 2 ? 'zwei' : 'drei');

export const de: Messages = {
  description: 'Sudoku in vielen Formen, allein, gemeinsam oder gegeneinander.',

  common: {
    cancel: 'Abbrechen', close: 'Schließen', back: 'Zurück', pause: 'Pause', resume: 'Fortsetzen', paused: 'Pausiert', tryAgain: 'Erneut versuchen',
    install: 'App installieren', share: 'Teilen', copied: 'Kopiert', copyFailed: 'Kopieren fehlgeschlagen', backToStart: 'Zur Startseite',
    somethingWrong: 'Alle Felder sind ausgefüllt, aber irgendwo steckt ein Fehler.',
  },

  nav: { solo: 'Solo', multi: 'Multiplayer', settings: 'Einstellungen' },
  update: { ready: 'Eine neue Version ist verfügbar.', apply: 'Jetzt aktualisieren' },

  shapes: {
    classic: { name: 'Klassisch', rule: 'Jede Zeile, jede Spalte und jeder Block enthält jede Ziffer einmal.' },
    jigsaw: { name: 'Jigsaw', rule: 'Statt Blöcken gibt es unregelmäßig geformte Gebiete.' },
    diagonal: { name: 'Diagonal', rule: 'Auch die beiden langen Diagonalen enthalten jede Ziffer einmal.' },
    windoku: { name: 'Windoku', rule: 'Auch die vier schattierten Fenster enthalten jede Ziffer einmal.' },
    twin: { name: 'Zwilling', rule: 'Zwei 9×9-Gitter teilen sich einen Block.' },
    samurai: { name: 'Samurai', rule: 'Fünf 9×9-Gitter überlappen sich an den Ecken.' },
  },

  difficulties: { easy: 'leicht', medium: 'mittel', hard: 'schwer', expert: 'sehr schwer', extreme: 'extrem' },

  puzzle: {
    shape: 'Form', size: 'Größe', difficulty: 'Schwierigkeit', symbols: 'Symbole',
    symbolSets: { digits: 'Ziffern', christmas: 'Weihnachtsschmuck', dota: 'Warcraft III / DotA' },
    styles: { christmas: 'weihnachtlich', dota: 'DotA' },
    grids: (n) => `${n} Gitter`,
    creating: 'Rätsel wird erstellt…',
    failed: (why) => `Das Rätsel konnte nicht erstellt werden: ${why}`,
  },

  ornaments: ['Stern', 'Tannenbaum', 'Christbaumkugel', 'Zuckerstange', 'Schneeflocke', 'Geschenk', 'Glocke', 'Schneemann', 'Kerze', 'Nikolausstrumpf', 'Lebkuchenmann', 'Stechpalme', 'Fäustling', 'Weihnachtsmütze', 'Rentier', 'Kranz'],

  home: {
    continue: 'Weiterspielen', newPuzzle: 'Neues Rätsel', start: 'Rätsel starten',
    progress: (filled, time) => `${filled} ausgefüllt, ${time}`,
    deleteGame: (game) => `${game} löschen`,
    deleteTitle: 'Dieses Spiel löschen?', deleteBody: 'Der Spielstand lässt sich nicht wiederherstellen.', delete: 'Löschen',
    record: (solved, best) => `${solved}× gelöst${best ? `, Bestzeit ${best}` : ''}`,
  },

  solo: {
    keepAwake: 'Bildschirm anlassen', awakeOn: 'Der Bildschirm bleibt beim Spielen an.', awakeOff: 'Der Bildschirm kann wieder ausgehen.', awakeRefused: 'Dein Gerät lässt den Bildschirm gerade nicht an, zum Beispiel wegen des Energiesparmodus.',
    notFound: 'Spiel nicht gefunden', notFoundBody: 'Vielleicht wurde es gelöscht oder auf einem anderen Gerät gespielt.',
    notSaving: 'Dieser Browser speichert deinen Spielstand nicht. Gib Speicherplatz frei oder verlasse den privaten Modus.',
    fillIn: 'Eintragen', remove: 'Entfernen', fillAndRemove: 'Alle Notizen eintragen und entfernen', resetNotes: 'Notizen zurücksetzen',
    solvedIn: (time) => `Gelöst in ${time}`,
    best: 'Deine Bestzeit für diese Rätselart.',
    summary: (mistakes, hints) => `${count(mistakes, 'Fehler', 'Fehler')}, ${count(hints, 'Tipp', 'Tipps')}.`,
    again: 'Weiteres Rätsel dieser Art', different: 'Anderes Rätsel wählen',
  },

  hint: {
    wrong: (digit) => `${digit} ist hier falsch.`,
    missing: 'In den Notizen dieses Feldes fehlt eine Ziffer, die noch möglich ist.',
    placed: 'Die durchgestrichenen Notizen sind überholt. Diese Ziffern stehen schon in derselben Zeile, Spalte oder einem anderen gemeinsamen Bereich.',
    house: (digit, house, noted) => (noted ? `Nach deinen Notizen passt ${digit} ${IN_HOUSE[house]} nur in ein Feld.` : `${digit} passt ${IN_HOUSE[house]} nur in ein Feld.`),
    cell: (digit, noted) => (noted ? `Nach deinen Notizen passt in dieses Feld nur noch ${digit}.` : `In dieses Feld passt nur noch ${digit}.`),
    locked: (digit, house, shared) =>
      `${digit} muss ${IN_HOUSE[house]} in einem der umrandeten Felder stehen. ${shared
        ? `Sie liegen alle ${SAME_HOUSE[shared]}, also kann ${digit} dort sonst nirgends stehen.`
        : `Felder, die mit ihnen allen eine Zeile, Spalte oder einen anderen Bereich teilen, scheiden dafür aus.`}`,
    naked: (digits, house, size) =>
      `In die ${cells(size)} umrandeten Felder passen nur ${digits}, damit sind diese dort vergeben. Kein anderes Feld ${IN_HOUSE[house]} kann sie enthalten.`,
    hidden: (digits, house, size) =>
      `${digits} passen ${IN_HOUSE[house]} nur in die ${cells(size)} umrandeten Felder. Etwas anderes kann dort also nicht stehen.`,
    turbot: (digit) =>
      `In mindestens einem umrandeten Feld steht ${digit}. Sonst müsste ${digit} in beiden getönten Feldern stehen, und die schließen sich gegenseitig aus. Felder, die mit beiden umrandeten einen Bereich teilen, scheiden für ${digit} also aus.`,
    wing: (digit, a, b) =>
      `Egal ob im getönten Feld ${a} oder ${b} steht: In einem der umrandeten Felder steht ${digit}. Felder, die mit beiden einen Bereich teilen, scheiden für ${digit} also aus.`,
    none: (digit) => `Hier hilft kein einfacher Schritt weiter. In dieses Feld gehört ${digit}.`,
  },

  board: {
    cell: (row, column, content) => `Zeile ${row}, Spalte ${column}: ${content}`,
    notes: (digits) => `Notizen ${digits}`,
    empty: 'leer', given: 'vorgegeben', conflict: 'Konflikt', clue: 'umrandet', strike: (digits) => `durchgestrichen ${digits}`, zoomIn: 'Vergrößern', zoomOut: 'Verkleinern',
  },

  pad: {
    undo: 'Zurück', undoLong: 'Zurück: letzten Schritt rückgängig machen', redo: 'Vor', redoLong: 'Vor: Schritt wiederholen', erase: 'Löschen', notes: 'Notizen',
    fill: 'Füllen', fillLong: 'Füllen: alle infrage kommenden Ziffern notieren', clear: 'Leeren', clearLong: 'Leeren: alle Notizen löschen', hint: 'Tipp',
  },

  brokers: {
    peerjs: { name: 'PeerJS', about: 'Stellt die Verbindung am schnellsten her. Nutzt den öffentlichen PeerJS-Server oder deinen eigenen.' },
    nostr: { name: 'Nostr-Relays', about: 'Kein zentraler Server. Der Verbindungsaufbau läuft über öffentliche Relays.' },
    mqtt: { name: 'MQTT', about: 'Der Verbindungsaufbau läuft über einen beliebigen MQTT-Broker mit WebSocket-Unterstützung.' },
    torrent: { name: 'BitTorrent-Tracker', about: 'Der Verbindungsaufbau läuft über WebTorrent-Tracker.' },
    manual: { name: 'Ohne Vermittlungsserver', about: 'Ihr tauscht Codes per QR-Code oder Chat aus. Funktioniert auch offline, etwa im selben WLAN, über einen Hotspot oder per Bluetooth-Tethering.' },
    local: { name: 'Dieser Browser', about: 'Zwei Fenster auf einem Gerät.' },
  },

  multi: {
    title: 'Multiplayer', yourName: 'Dein Name', namePlaceholder: 'Für andere sichtbar',
    connectThrough: 'Verbinden über', serverSettings: 'Servereinstellungen',
    openTitle: 'Raum öffnen', openBody: 'Du wählst das Rätsel und den Modus. Bis zu 8 Personen.', open: 'Raum öffnen', opening: 'Raum wird geöffnet…',
    joinTitle: 'Raum beitreten', joinBody: 'Nutze dieselbe Verbindungsart wie der Host oder öffne einfach den Einladungslink.',
    roomCode: 'Raumcode', join: 'Beitreten',
    invited: 'Du bist eingeladen', incomplete: 'Diese Einladung ist unvollständig', incompleteBody: 'Bitte den Host, den Link noch einmal zu schicken.', enterCode: 'Stattdessen Code eingeben',
    joinRoom: (code) => <>Raum {code} beitreten</>,
    connectsThrough: (broker, servers) => `Verbindung über ${broker}${servers && `: ${servers}`}.`,
    answerTitle: 'Einladung annehmen', answerBody: 'Füge den Einladungscode des Hosts ein oder scanne ihn. Du bekommst einen Antwortcode zum Zurückschicken.',
    inviteCode: 'Einladungscode', createReply: 'Antwort erstellen',
    replyTitle: 'Schick diese Antwort an den Host', replyBody: 'Das Match öffnet sich hier, sobald der Host sie eingibt. Lass diese Seite offen.', copyReply: 'Antwortcode kopieren',
  },

  qr: { label: 'QR-Code mit der Einladung', scan: 'QR-Code scannen', stop: 'Kamera stoppen', failed: 'Die Kamera konnte nicht geöffnet werden.' },

  room: {
    title: (code) => (code ? <>Raum {code}</> : 'Dein Raum'),
    returning: 'Zurück zu deinem Raum…',
    returningTo: (code) => <>Zurück zu Raum {code}…</>,
    returningBody: 'Du wirst so schnell wie möglich wieder verbunden.',
    joining: (code) => (code ? <>Du trittst Raum {code} bei…</> : 'Du trittst dem Match bei…'),
    joiningBody: 'Das kann bis zu einer halben Minute dauern.',
    closedByHost: 'Der Host hat diesen Raum geschlossen', couldNotJoin: 'Beitritt nicht möglich',
    notReachable: (why) => `Andere können noch nicht beitreten. ${why} Neuer Versuch läuft…`,
    hosting: (code) => (code ? <>Du hostest Raum {code}.</> : 'Du hostest ein Match.'),
    stillIn: (code) => (code ? <>Du bist noch in Raum {code}.</> : 'Du bist noch in einem Match.'),
    moved: 'Dieser Raum ist in einem anderen Fenster geöffnet', movedBody: 'Du kannst immer nur in einem Fenster oder einer App gleichzeitig darin sein. Das Match läuft dort weiter.', continueHere: 'Hier weiterspielen',
    return: 'Zurückkehren', close: 'Raum schließen', leave: 'Raum verlassen', you: 'du',
    player: (slot) => `Spieler ${slot}`,
    onlyThisDevice: 'Einladungslinks von hier öffnen sich nur auf diesem Gerät. Um andere einzuladen, starte den Server mit „npm run lan“.',
    openHere: 'Öffne diesen Link in einem anderen Fenster dieses Browsers.', shareCode: 'Andere können den QR-Code scannen, den Link öffnen oder den Code eintippen.',
    copyLink: 'Einladungslink kopieren',
    ownInvite: 'Jede Person braucht eine eigene Einladung.', invitePlayer: 'Jemanden einladen', preparing: 'Einladung wird vorbereitet…',
    step1: '1. Lass die andere Person den QR-Code scannen oder schick ihr den Link.', step2: '2. Gib den Antwortcode ein, den sie bekommt.',
    replyCode: 'Antwortcode', connect: 'Verbinden', connecting: 'Verbindung wird aufgebaut…',
    mode: 'Modus', penalty: 'Falsche Ziffer kostet', points: (n) => (n ? count(n, 'Punkt', 'Punkte') : 'Nichts'),
    fillNotes: 'Füllen und Leeren', fillNotesHint: 'Knöpfe, die alle Notizen auf einmal eintragen oder löschen.',
    lockout: 'und sperrt dich für', nobodyYet: 'Außer dir ist noch niemand da. Du kannst schon starten, andere können später dazukommen.',
    start: 'Match starten', waiting: 'Warten auf den Host…', puzzle: (puzzle) => `Rätsel: ${puzzle}`,
  },

  connection: {
    you: 'Du', server: 'Server', host: 'Host', others: 'Andere',
    reconnecting: 'Verbindung unterbrochen. Sie wird wiederhergestellt…',
    trouble: {
      offline: 'Du bist offline.',
      broker: 'Du bist online, aber der Server, über den sich die Geräte finden, nimmt die Verbindung nicht an. Vielleicht ist er überlastet.',
      host: 'Der Host antwortet nicht. Vielleicht ist er offline oder in einer anderen App.',
    },
    retrying: 'Verbindung wird wiederhergestellt…', next: (seconds) => `Nächster Versuch in ${seconds} s.`, tryNow: 'Jetzt versuchen',
    otherType: 'Falls das anhält, hilft ein neuer Raum mit einer anderen Verbindungsart. Der Host wählt sie unter „Verbinden über“ aus.',
    hostOffline: 'Du bist offline. Die anderen können dieses Gerät nicht erreichen.',
  },

  modes: {
    coop: { name: 'Gemeinsam', about: 'Ihr löst das Rätsel zusammen, mit gemeinsamen Notizen.' },
    race: { name: 'Wettrennen', about: 'Alle lösen dasselbe Rätsel für sich. Wer zuerst fertig ist, gewinnt.' },
    claim: { name: 'Eroberung', about: 'Wer ein Feld löst, erobert es und deckt es für alle auf. Wer die meisten Felder hat, gewinnt.' },
  },

  rules: {
    helpers: (outdated, fill) => `${{
      remove: 'Eingetragene Ziffern verschwinden aus den Notizen ringsum.', strike: 'Eingetragene Ziffern werden in den Notizen ringsum durchgestrichen.', keep: 'Notizen ändern sich nicht, wenn eine Ziffer eingetragen wird.',
    }[outdated]} ${fill ? 'Alle Notizen lassen sich auf einmal eintragen oder löschen.' : 'Notizen lassen sich nicht alle auf einmal eintragen oder löschen.'}`,
    coop: (marked) => (marked ? 'Fehler werden sofort markiert.' : 'Fehler werden nicht markiert.'),
    race: 'Ein ausgefülltes Gitter mit Fehlern zählt nicht. Du erfährst nur, dass etwas nicht stimmt, aber nicht, wo.',
    claim: (points, seconds) => {
      const cost = [points > 0 && `kostet ${count(points, 'Punkt', 'Punkte')}`, seconds > 0 && `sperrt dich für ${seconds} Sekunden`].filter(Boolean);
      return `Eine falsche Ziffer ${cost.length ? cost.join(' und ') : 'hat keine Folgen'}.`;
    },
  },

  match: {
    you: 'Du', someone: 'Jemand', offline: '(offline)', left: '(ausgestiegen)',
    pauseAll: 'Für alle pausieren', resumeAll: 'Für alle fortsetzen', invite: 'Andere einladen',
    pausedBy: (name) => `${name === null ? 'Du hast' : `${name} hat`} das Match pausiert.`,
    resumedBy: (name) => `${name === null ? 'Du hast' : `${name} hat`} das Match fortgesetzt`,
    took: (name) => `${name === null ? 'Du hast' : `${name} hat`} ein Feld erobert.`,
    missed: (name) => `${name === null ? 'Du lagst' : `${name} lag`} daneben.`,
    locked: (seconds) => `Falsche Ziffer. Gesperrt für ${seconds} s.`,
    needInvite: 'Bitte um eine neue Einladung, um deinen Platz zurückzubekommen.', answerInvite: 'Einladung annehmen',
    seatKept: 'Wer die Verbindung verloren hat, bekommt seinen Platz zurück.',
    solvedTogether: (time) => `Gemeinsam gelöst in ${time}`, solvedIn: (time) => `Gelöst in ${time}.`,
    ended: 'Match beendet', noWinner: 'Match beendet, niemand gewinnt',
    draw: (names) => `Unentschieden: ${names}`,
    wins: (name) => (name === null ? 'Du gewinnst' : `${name} gewinnt`),
    player: 'Name', points: 'Punkte', misses: 'Fehler',
    again: 'Noch einmal spielen', change: 'Rätsel oder Modus ändern', hostCanStart: 'Der Host kann ein weiteres Match starten.',
  },

  leaving: {
    closeTitle: (code) => (code ? `Raum ${code} schließen?` : 'Deinen Raum schließen?'),
    leaveTitle: (code) => (code ? `Raum ${code} verlassen?` : 'Diesen Raum verlassen?'),
    closeBody: 'Das beendet den Raum für alle.', leaveBody: 'Die anderen können ohne dich weitermachen.',
    keepOpen: 'Raum offen lassen und zurückgehen', stayIn: 'Im Raum bleiben und zurückgehen',
    matchTitle: 'Dieses Match verlassen?',
    pause: 'Pausieren und zurückgehen', stayPaused: 'Pausiert lassen und zurückgehen',
    pauseAlone: 'Du kannst später zurückkehren.', pauseHint: 'Das Match ist für alle pausiert. Du kannst später zurückkehren.',
    end: 'Match beenden', endHint: 'Beendet das Match, der Raum bleibt offen.',
    closeAlone: 'Beendet das Match und den Raum.', closeHint: 'Beendet das Match und den Raum für alle.', leaveHint: 'Die anderen spielen ohne dich weiter.',
    stillHosting: (code) => (code ? `Du hostest noch Raum ${code}` : 'Du hostest noch einen Raum'),
    stillIn: (code) => (code ? `Du bist noch in Raum ${code}` : 'Du bist noch in einem Raum'),
    oneRoom: 'Du kannst immer nur in einem Raum sein.', returnToRoom: 'Zu diesem Raum zurückkehren',
    closeAndGo: 'Schließen und fortfahren', closeAndGoHint: 'Beendet diesen Raum für alle.',
    leaveAndGo: 'Verlassen und fortfahren',
  },

  settings: {
    // Keeps the English word, so the setting can be found by someone who cannot read German.
    display: 'Anzeige', language: 'Sprache (Language)',
    automaticLanguage: (name) => <>Automatisch ({name})</>,
    appearance: 'Farbschema',
    themes: { auto: 'Automatisch', light: 'Hell / Blau', dark: 'Dunkelgrün / Blau', 'black-blue': 'Schwarz / Blau', 'black-pink': 'Schwarz / Pink' },
    linkedTheme: 'Dieses Farbschema stammt aus dem geöffneten Link und ist nicht gespeichert.', keepTheme: 'Behalten', ownTheme: 'Zurück zu meinem',
    playing: 'Spiel',
    showMistakes: 'Fehler sofort markieren', showMistakesHint: 'Wenn ausgeschaltet, werden nur doppelte Ziffern markiert.',
    outdated: 'Notizen, deren Ziffer eingetragen wurde', outdatedHint: 'Gilt für Notizen in derselben Zeile, Spalte oder einem anderen gemeinsamen Bereich.',
    outdatedOptions: { remove: 'Entfernen', strike: 'Durchstreichen', keep: 'Stehen lassen' },
    roomsDecide: 'Im Mehrspielermodus legt der Host die Hilfen für Notizen und Fehler fest. Sie gelten für alle im Raum.',
    digitFirst: 'Erst Ziffer, dann Felder wählen', digitFirstHint: 'Wähle eine Ziffer und tippe dann auf alle Felder, in die sie gehört.',
    servers: 'Server',
    serversBody: (link) => <>Gilt für die Verbindungsart, die du unter {link('Multiplayer')} auswählst. Für leere Felder werden öffentliche Server genutzt. Einladungslinks enthalten deine Adressen.</>,
    notSaved: (address) => `Nicht gespeichert: „${address}“ ist keine gültige Adresse.`,
    example: (address) => `Beispiel: ${address}`,
    peerServer: 'PeerJS-Server',
    relays: { nostr: 'Nostr-Relays', mqtt: 'MQTT-Broker', torrent: 'BitTorrent-Tracker' },
    relayHint: 'Eine Adresse pro Zeile, beginnend mit wss://', socketHint: 'Eine WebSocket-Adresse pro Zeile, beginnend mit wss://',
    firewall: 'STUN und TURN',
    stun: 'STUN-Server', stunHint: 'Helfen Geräten in unterschiedlichen Netzwerken, einander zu finden. Im selben Netzwerk nicht nötig.',
    turn: 'TURN-Server', turnHint: (address) => `Leitet Daten weiter, wenn keine direkte Verbindung möglich ist. Beispiel: ${address}`,
    turnUser: 'TURN-Benutzername', turnPass: 'TURN-Passwort', turnPassHint: 'Wird auf diesem Gerät gespeichert und steht nie in Einladungslinks.',
    reset: 'Servereinstellungen zurücksetzen',
    keyboard: 'Tastatur',
    keys: [
      ['Pfeiltasten', 'Feld wechseln'], ['1–9, A–G', 'Ziffer eintragen'], ['Umschalt + Ziffer', 'Notiz eintragen'], ['N oder Leertaste', 'Notizmodus ein- oder ausschalten'],
      ['Rücktaste', 'Löschen'], ['H', 'Tipp'], ['Strg + Z, Strg + Y', 'Rückgängig, wiederholen'],
    ],
    localFirst: 'Sudowars ist local-first: Deine Spiele, Einstellungen und Bestzeiten bleiben auf diesem Gerät, auf Servern wird nichts gespeichert. Nur der Multiplayer nutzt Server, um die Mitspielenden miteinander zu verbinden.',
    dotaCredits: 'Die Symbole für Warcraft III / DotA zeigen Figuren aus Warcraft III von Blizzard Entertainment sowie aus DotA und Dota 2 von Valve. Sie wurden für diese App modelliert und enthalten keine Grafiken aus den Spielen. Die Rechte an Figuren und Namen liegen bei ihren Inhabern. Sudowars ist ein inoffizielles Fanprojekt ohne Verbindung zu Blizzard oder Valve.',
    about: 'Über Sudowars', license: 'Sudowars ist Open Source und steht unter der MIT-Lizenz.', source: 'Quellcode auf GitHub', licenses: 'Open-Source-Lizenzen',
  },

  licenses: {
    title: 'Open-Source-Lizenzen', body: 'Sudowars nutzt die folgenden Open-Source-Pakete und Schriften. Öffne einen Eintrag, um die Lizenz im Original zu lesen.',
    failed: 'Die Liste konnte nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.', loading: 'Wird geladen…', back: 'Zurück zu den Einstellungen',
  },

  errors: {
    noSuchRoom: 'Kein Spiel mit diesem Code gefunden. Prüfe den Code und ob der Host noch online ist.',
    codeInUse: 'Dieser Raumcode wird schon verwendet. Öffne einen neuen Raum.',
    brokerLost: 'Die Verbindung zum Vermittlungsserver ist abgebrochen.',
    brokerUnreachable: 'Der Vermittlungsserver ist nicht erreichbar.',
    brokerSilent: 'Der Vermittlungsserver hat nicht geantwortet.',
    brokerBusy: 'Zu viele Verbindungsversuche in kurzer Zeit. Warte ein paar Minuten.',
    hostSilent: 'Der Host hat nicht geantwortet. Vielleicht blockiert eine Firewall die Verbindung.',
    noWebRtc: 'Dieser Browser unterstützt keine Peer-to-Peer-Verbindungen.',
    notOnRelays: 'Über diese Relays wurde kein Spiel mit diesem Code gefunden.',
    noWindow: 'Dieser Raum ist in keinem anderen Fenster geöffnet.',
    needsHttps: 'Diese Verbindungsart braucht HTTPS. Nutze stattdessen PeerJS oder „Ohne Vermittlungsserver“.',
    noRoomCodes: 'Beim manuellen Verbinden gibt es keine Raumcodes.',
    codeIncomplete: 'Dieser Code ist unvollständig. Kopiere ihn ganz und versuch es noch einmal.',
    gotReplyCode: 'Das ist ein Antwortcode. Füge den Einladungscode des Hosts ein.',
    gotInviteCode: 'Das ist ein Einladungscode. Füge den Antwortcode der anderen Person ein.',
    devicesUnreachable: 'Die Geräte konnten sich nicht erreichen. Verbinde beide mit demselben Netzwerk und versuch es noch einmal.',
    connectionLost: 'Die Verbindung zum Host ist abgebrochen.',
    offline: 'Du bist offline. Prüfe die Internetverbindung dieses Geräts.',
    connectionFailed: 'Verbindung fehlgeschlagen.',
    cancelled: 'Abgebrochen',
    differentVersion: 'Der Host nutzt eine andere Version von Sudowars. Lade die Seite auf beiden Geräten neu.',
    invalidRequest: 'Ungültige Anfrage.',
    roomFull: 'Dieser Raum ist voll.',
    puzzleUnavailable: 'Diese Rätselart ist nicht verfügbar.',
    generatorFailed: 'Der Rätselgenerator konnte nicht geladen werden.',
  },
};
