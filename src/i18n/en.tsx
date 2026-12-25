import type { ComponentChildren } from 'preact';
import type { Outdated } from '../game/board';
import type { House } from '../engine/layout';
import type { Difficulty, ShapeId, SymbolSet } from '../engine/variants';
import type { BrokerKind } from '../game/settings';
import type { Theme } from '../game/themes';
import type { Mode } from '../match/protocol';

type Node = ComponentChildren;

const count = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;

const IN_HOUSE: Record<House['kind'], string> = {
  row: 'in this row', column: 'in this column', box: 'in this box', region: 'in this region', diagonal: 'in this diagonal', window: 'in this window',
};
const SAME_HOUSE: Record<House['kind'], string> = {
  row: 'the same row', column: 'the same column', box: 'the same box', region: 'the same region', diagonal: 'the same diagonal', window: 'the same window',
};
const cells = (n: number) => (n === 2 ? 'two' : 'three');

/**
 * The reference for all other languages. Texts with parts that vary are functions that return
 * the whole sentence, because word order and grammar differ between languages.
 */
export const en = {
  description: 'Sudoku in many shapes, alone, together or against each other.',

  common: {
    cancel: 'Cancel', close: 'Close', back: 'Back', pause: 'Pause', resume: 'Resume', paused: 'Paused', tryAgain: 'Try again',
    install: 'Install app', share: 'Share', copied: 'Copied', copyFailed: 'Copy failed', backToStart: 'Back to start',
    somethingWrong: 'The board is full, but something is wrong. Keep looking.',
  },

  nav: { solo: 'Solo', multi: 'Multiplayer', settings: 'Settings' },
  update: { ready: 'A new version is ready.', apply: 'Update now' },

  shapes: {
    classic: { name: 'Classic', rule: 'Every row, column and box holds each digit once.' },
    jigsaw: { name: 'Jigsaw', rule: 'Irregular regions replace the boxes.' },
    diagonal: { name: 'Diagonal', rule: 'Both long diagonals also hold each digit once.' },
    windoku: { name: 'Windoku', rule: 'Four shaded windows also hold each digit once.' },
    twin: { name: 'Twin', rule: 'Two 9×9 grids share one box.' },
    samurai: { name: 'Samurai', rule: 'Five 9×9 grids overlap at the corners.' },
  } satisfies Record<ShapeId, { name: string; rule: string }>,

  /** As used within a sentence. */
  difficulties: { easy: 'easy', medium: 'medium', hard: 'hard', expert: 'expert', extreme: 'extreme' } satisfies Record<Difficulty, string>,

  puzzle: {
    shape: 'Shape', size: 'Size', difficulty: 'Difficulty', symbols: 'Symbols',
    symbolSets: { digits: 'Digits', christmas: 'Christmas ornaments', dota: 'Warcraft III / DotA' } satisfies Record<SymbolSet, string>,
    /** As used at the end of a puzzle's description. */
    styles: { christmas: 'Christmas', dota: 'DotA' },
    grids: (n: number) => `${n} grids`,
    creating: 'Creating puzzle…',
    failed: (why: string) => `Could not create a puzzle: ${why}`,
  },

  ornaments: ['Star', 'Tree', 'Bauble', 'Candy cane', 'Snowflake', 'Gift', 'Bell', 'Snowman', 'Candle', 'Stocking', 'Gingerbread man', 'Holly', 'Mitten', 'Santa hat', 'Reindeer', 'Wreath'],

  home: {
    continue: 'Continue', newPuzzle: 'New puzzle', start: 'Start puzzle',
    progress: (filled: string, time: string) => `${filled} filled, ${time}`,
    deleteGame: (game: string) => `Delete ${game}`,
    deleteTitle: 'Delete this game?', deleteBody: 'Its progress cannot be restored.', delete: 'Delete',
    record: (solved: number, best: string | null) => `Solved ${solved}×${best ? `, best ${best}` : ''}`,
  },

  solo: {
    keepAwake: 'Keep screen on', awakeOn: 'The screen stays on while you play.', awakeOff: 'The screen can turn off again.', awakeRefused: 'Your device does not allow keeping the screen on right now, for example because of battery saver.',
    notFound: 'Game not found', notFoundBody: 'It may have been deleted, or it was played on another device.',
    notSaving: 'This browser is not saving your progress. Free up storage or leave private mode.',
    fillIn: 'Fill it in', remove: 'Remove', fillAndRemove: 'Fill in all notes and remove', resetNotes: 'Reset its notes',
    solvedIn: (time: string) => `Solved in ${time}`,
    best: 'Your best time for this puzzle type.',
    summary: (mistakes: number, hints: number) => `${count(mistakes, 'mistake', 'mistakes')}, ${count(hints, 'hint', 'hints')}.`,
    again: 'Another like this', different: 'Choose a different puzzle',
  },

  hint: {
    wrong: (digit: string) => `${digit} is wrong here.`,
    missing: 'The notes of this cell lack a digit that is still possible.',
    placed: 'The crossed-out notes are out of date. Those digits are already in the same row, column or other area.',
    house: (digit: string, house: House['kind'], noted: boolean) => `${noted ? 'Going by your notes, ' : ''}${digit} fits only one cell ${IN_HOUSE[house]}.`,
    cell: (digit: string, noted: boolean) => (noted ? `Going by your notes, only ${digit} is left for this cell.` : `Only ${digit} is left for this cell.`),
    /* The outlined cells and crossed-out notes are what the player sees on the board. */
    locked: (digit: string, house: House['kind'], shared: House['kind'] | null) =>
      `${digit} must be in one of the outlined cells ${IN_HOUSE[house]}. ${shared
        ? `They are all in ${SAME_HOUSE[shared]}, so ${digit} can’t be anywhere else there.`
        : `So it can’t be in a cell that shares a row, column or other area with all of them.`}`,
    naked: (digits: string, house: House['kind'], size: number) =>
      `The ${cells(size)} outlined cells can only hold ${digits}, so those are used up there. No other cell ${IN_HOUSE[house]} can have them.`,
    hidden: (digits: string, house: House['kind'], size: number) =>
      `${digits} fit only in the ${cells(size)} outlined cells ${IN_HOUSE[house]}, so nothing else can go there.`,
    turbot: (digit: string) =>
      `At least one outlined cell must be ${digit}: if neither were, both shaded cells would have to be, and those rule each other out. So ${digit} can’t be in a cell that shares an area with both outlined ones.`,
    wing: (digit: string, a: string, b: string) =>
      `Whether the shaded cell is ${a} or ${b}, one of the outlined cells must be ${digit}. So ${digit} can’t be in a cell that shares an area with both.`,
    none: (digit: string) => `No simple step here. This cell is ${digit}.`,
  },

  board: {
    cell: (row: number, column: number, content: string) => `Row ${row}, column ${column}: ${content}`,
    notes: (digits: string) => `notes ${digits}`,
    empty: 'empty', given: 'given', conflict: 'conflict', clue: 'outlined', strike: (digits: string) => `crossed out ${digits}`, zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  },

  /** The labels sit on narrow buttons. The `…Long` texts explain them and start with the label. */
  pad: {
    undo: 'Undo', undoLong: 'Undo', redo: 'Redo', redoLong: 'Redo', erase: 'Erase', notes: 'Notes',
    fill: 'Fill', fillLong: 'Fill: pencil in every possible digit', clear: 'Clear', clearLong: 'Clear: erase all notes', hint: 'Hint',
  },

  brokers: {
    peerjs: { name: 'PeerJS', about: 'Fastest to connect. Uses the public PeerJS server or your own.' },
    nostr: { name: 'Nostr relays', about: 'No single server. Handshakes go through public relays.' },
    mqtt: { name: 'MQTT', about: 'Handshakes go through any MQTT broker with WebSocket support.' },
    torrent: { name: 'BitTorrent trackers', about: 'Handshakes go through WebTorrent trackers.' },
    manual: { name: 'No broker', about: 'Swap codes by QR or chat. Works offline on a shared network, hotspot or Bluetooth tethering.' },
    local: { name: 'This browser', about: 'Two windows on one device.' },
  } satisfies Record<BrokerKind, { name: string; about: string }>,

  multi: {
    title: 'Multiplayer', yourName: 'Your name', namePlaceholder: 'Shown to other players',
    connectThrough: 'Connect through', serverSettings: 'Server settings',
    openTitle: 'Open a room', openBody: 'You pick the puzzle and the mode. Up to 8 players.', open: 'Open a room', opening: 'Opening room…',
    joinTitle: 'Join a room', joinBody: 'Use the same connection type as the host, or just open their invite link.',
    roomCode: 'Room code', join: 'Join',
    invited: 'You are invited', incomplete: 'This invite is incomplete', incompleteBody: 'Ask the host to send the link again.', enterCode: 'Enter a code instead',
    joinRoom: (code: Node): Node => <>Join room {code}</>,
    connectsThrough: (broker: string, servers: string) => `Connects through ${broker}${servers && `: ${servers}`}.`,
    answerTitle: 'Answer an invite', answerBody: "Paste or scan the host's invite code. You get a reply code to send back.",
    inviteCode: 'Invite code', createReply: 'Create reply',
    replyTitle: 'Send this reply to the host', replyBody: 'The match opens here as soon as the host enters it. Keep this page open.', copyReply: 'Copy reply code',
  },

  qr: { label: 'QR code with the invite', scan: 'Scan QR code', stop: 'Stop camera', failed: 'The camera could not be opened.' },

  room: {
    title: (code: Node): Node => (code ? <>Room {code}</> : 'Your room'),
    returning: 'Returning to your room…',
    returningTo: (code: Node): Node => <>Returning to room {code}…</>,
    returningBody: 'You will be connected as soon as possible.',
    joining: (code: Node): Node => (code ? <>Joining room {code}…</> : 'Joining the match…'),
    joiningBody: 'This can take up to half a minute.',
    closedByHost: 'The host closed this room', couldNotJoin: 'Could not join',
    notReachable: (why: string) => `Others cannot join yet. ${why} Trying again…`,
    hosting: (code: Node): Node => (code ? <>You are hosting room {code}.</> : 'You are hosting a match.'),
    stillIn: (code: Node): Node => (code ? <>You are still in room {code}.</> : 'You are still in a match.'),
    moved: 'This room is open in another window', movedBody: 'You can only be in it from one window or app at a time. The match goes on there.', continueHere: 'Continue here',
    return: 'Return', close: 'Close room', leave: 'Leave room', you: 'you',
    player: (slot: number) => `Player ${slot}`,
    onlyThisDevice: 'Invite links from here only open on this device. To invite others, start the server with “npm run lan”.',
    openHere: 'Open this link in another window of this browser.', shareCode: 'Others can scan this, open the link or type the code.',
    copyLink: 'Copy invite link',
    ownInvite: 'Each player needs their own invite.', invitePlayer: 'Invite a player', preparing: 'Preparing invite…',
    step1: '1. Let the other player scan this, or send them the link.', step2: '2. Enter the reply code they get.',
    replyCode: 'Reply code', connect: 'Connect', connecting: 'Connecting…',
    mode: 'Mode', penalty: 'Wrong digit costs', points: (n: number) => (n ? count(n, 'point', 'points') : 'Nothing'),
    fillNotes: 'Fill and clear', fillNotesHint: 'Buttons that fill in or clear all notes at once.',
    lockout: 'and locks you out for', nobodyYet: 'Nobody else is here yet. You can start now, and others can join later.',
    start: 'Start match', waiting: 'Waiting for the host to start.', puzzle: (puzzle: string) => `Puzzle: ${puzzle}`,
  },

  connection: {
    you: 'You', server: 'Server', host: 'Host', others: 'Others',
    reconnecting: 'Connection lost. Reconnecting…',
    trouble: {
      offline: 'You are offline.',
      broker: 'You are online, but the server that helps the devices find each other is not accepting the connection. It may be overloaded.',
      host: 'The host is not answering. They may be offline or in another app.',
    },
    retrying: 'Reconnecting…', next: (seconds: number) => `Next attempt in ${seconds} s.`, tryNow: 'Try now',
    otherType: 'If this lasts, a new room with another connection type will help: the host can choose one under “Connect through”.',
    hostOffline: 'You are offline. The others cannot reach this device.',
  },

  modes: {
    coop: { name: 'Together', about: 'One shared board, shared notes. Solve it as a team.' },
    race: { name: 'Race', about: 'Same puzzle, private boards. First to solve all of it wins.' },
    claim: { name: 'Conquest', about: 'Solve a cell and it is yours, revealed to everyone. Most cells wins.' },
  } satisfies Record<Mode, { name: string; about: string }>,

  rules: {
    helpers: (outdated: Outdated, fill: boolean) => `${{
      remove: 'Placing a digit removes it from notes nearby.', strike: 'Placing a digit crosses it out in notes nearby.', keep: 'Notes are not updated when a digit is placed.',
    }[outdated]} ${fill ? 'All notes can be filled in or cleared at once.' : 'Notes can’t be filled in or cleared all at once.'}`,
    coop: (marked: boolean): string => (marked ? 'Mistakes are marked right away.' : 'Mistakes are not marked.'),
    race: 'A full board with a mistake does not count. You are told that something is wrong, but not where.',
    claim: (points: number, seconds: number) => {
      const cost = [points > 0 && `costs ${count(points, 'point', 'points')}`, seconds > 0 && `locks you out for ${seconds} seconds`].filter(Boolean);
      return `A wrong digit ${cost.length ? cost.join(' and ') : 'has no penalty'}.`;
    },
  },

  /** Where a player is named, null stands for the reader. */
  match: {
    you: 'You', someone: 'Someone', offline: '(offline)', left: '(left)',
    pauseAll: 'Pause for everyone', resumeAll: 'Resume for everyone', invite: 'Invite players',
    pausedBy: (name: string | null) => `${name ?? 'You'} paused the match.`,
    resumedBy: (name: string | null) => `${name ?? 'You'} resumed the match`,
    took: (name: string | null) => `${name ?? 'You'} took a cell.`,
    missed: (name: string | null) => `${name ?? 'You'} missed.`,
    locked: (seconds: number) => `Wrong digit. Locked for ${seconds} s.`,
    needInvite: 'Ask for a new invite to get your seat back.', answerInvite: 'Answer an invite',
    seatKept: 'Players who lost their connection get their seat back.',
    solvedTogether: (time: string) => `Solved together in ${time}`, solvedIn: (time: string) => `Solved in ${time}.`,
    ended: 'Match ended', noWinner: 'Match ended without a winner',
    draw: (names: string) => `Draw between ${names}`,
    wins: (name: string | null): string => (name === null ? 'You win' : `${name} wins`),
    player: 'Player', points: 'Points', misses: 'Misses',
    again: 'Play again', change: 'Change puzzle or mode', hostCanStart: 'The host can start another match.',
  },

  leaving: {
    closeTitle: (code: string) => (code ? `Close room ${code}?` : 'Close your room?'),
    leaveTitle: (code: string) => (code ? `Leave room ${code}?` : 'Leave this room?'),
    closeBody: 'This ends the room for everyone in it.', leaveBody: 'The others can go on without you.',
    keepOpen: 'Keep the room open and go back', stayIn: 'Stay in the room and go back',
    matchTitle: 'Leave this match?',
    pause: 'Pause and go back', stayPaused: 'Stay paused and go back',
    pauseAlone: 'You can return to it later.', pauseHint: 'The match waits for everyone. You can return to it later.',
    end: 'End match', endHint: 'Stops the match but keeps the room open.',
    closeAlone: 'Ends the match and the room.', closeHint: 'Ends the match and the room for everyone.', leaveHint: 'The others play on without you.',
    stillHosting: (code: string) => (code ? `You are still hosting room ${code}` : 'You are still hosting your room'),
    stillIn: (code: string) => (code ? `You are still in room ${code}` : 'You are still in a room'),
    oneRoom: 'You can only be in one room at a time.', returnToRoom: 'Return to that room',
    closeAndGo: 'Close it and continue', closeAndGoHint: 'Ends that room for everyone in it.',
    leaveAndGo: 'Leave it and continue',
  },

  settings: {
    display: 'Display', language: 'Language',
    automaticLanguage: (name: Node): Node => <>Automatic ({name})</>,
    appearance: 'Appearance',
    themes: { auto: 'Automatic', light: 'Light / Blue', dark: 'Dark green / Blue', 'black-blue': 'Black / Blue', 'black-pink': 'Black / Pink' } satisfies Record<Theme, string>,
    linkedTheme: 'This theme comes from the link you opened and is not saved.', keepTheme: 'Keep it', ownTheme: 'Back to my theme',
    playing: 'Playing',
    showMistakes: 'Mark mistakes right away', showMistakesHint: 'When off, only repeated digits are marked.',
    outdated: 'Notes whose digit has been placed', outdatedHint: 'Applies to notes in the same row, column or other area as the new digit.',
    outdatedOptions: { remove: 'Remove', strike: 'Cross out', keep: 'Leave' } satisfies Record<Outdated, string>,
    roomsDecide: 'In multiplayer, the host sets the help with notes and mistakes for everyone in the room.',
    digitFirst: 'Pick the digit first', digitFirstHint: 'Choose a digit, then tap every cell it goes in.',
    servers: 'Servers',
    serversBody: (link: (label: string) => Node): Node => <>Used by the connection type you choose under {link('Multiplayer')}. Leave a field empty for the public servers. Invite links include your addresses.</>,
    notSaved: (address: string) => `Not saved: “${address}” is not a valid address.`,
    example: (address: string) => `Example: ${address}`,
    peerServer: 'PeerJS server',
    relays: { nostr: 'Nostr relays', mqtt: 'MQTT brokers', torrent: 'BitTorrent trackers' },
    relayHint: 'One address per line, starting with wss://', socketHint: 'One WebSocket address per line, starting with wss://',
    firewall: 'STUN and TURN',
    stun: 'STUN servers', stunHint: 'Help devices on different networks find each other. Not needed on a shared network.',
    turn: 'TURN server', turnHint: (address: string) => `Relays traffic when a direct connection is impossible. Example: ${address}`,
    turnUser: 'TURN user name', turnPass: 'TURN password', turnPassHint: 'Stored on this device and never put in invite links.',
    reset: 'Reset servers',
    keyboard: 'Keyboard',
    keys: [
      ['Arrows', 'Move'], ['1–9, A–G', 'Enter a digit'], ['Shift + digit', 'Enter a note'], ['N or Space', 'Switch notes on or off'],
      ['Backspace', 'Erase'], ['H', 'Hint'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'],
    ],
    localFirst: 'Sudowars is local-first: your games, settings and best times stay on this device, and nothing is stored on a server. Only multiplayer uses servers, to connect the players with each other.',
    dotaCredits: 'The Warcraft III / DotA symbols show characters from Warcraft III by Blizzard Entertainment and from DotA and Dota 2 by Valve. They were modelled for this app and use no artwork from the games. The characters and names belong to their owners. Sudowars is an unofficial fan project and is not affiliated with or endorsed by Blizzard or Valve.',
    about: 'About', license: 'Sudowars is open source under the MIT License.', source: 'Source code on GitHub', licenses: 'Third-party licenses',
  },

  licenses: {
    title: 'Third-party licenses', body: 'Sudowars is built with the open source packages and fonts below. Open one to read its license.',
    failed: 'The list could not be loaded. Check your connection and reload the page.', loading: 'Loading…', back: 'Back to settings',
  },

  /** Keys travel between devices, so rename them with care. */
  errors: {
    noSuchRoom: 'No game found with that code. Check the code and that the host is still online.',
    codeInUse: 'That room code is already in use. Open a new room.',
    brokerLost: 'Lost the connection to the broker.',
    brokerUnreachable: 'The broker could not be reached.',
    brokerSilent: 'The broker did not answer.',
    brokerBusy: 'Too many connection attempts in a short time. Wait a few minutes.',
    hostSilent: 'The host did not answer. A firewall may be blocking the connection.',
    noWebRtc: 'This browser does not support peer-to-peer connections.',
    notOnRelays: 'No game found with that code through these relays.',
    noWindow: 'No open window is hosting this room.',
    needsHttps: 'This connection type needs HTTPS. Use PeerJS or “No broker” instead.',
    noRoomCodes: 'Manual pairing has no room codes.',
    codeIncomplete: 'That code is incomplete. Copy all of it and try again.',
    gotReplyCode: 'That is a reply code. Paste the invite code from the host.',
    gotInviteCode: 'That is an invite code. Paste the reply code from the other player.',
    devicesUnreachable: 'The devices could not reach each other. Put both on the same network and try again.',
    connectionLost: 'The connection to the host was lost.',
    offline: 'You are offline. Check the internet connection of this device.',
    connectionFailed: 'Connection failed.',
    cancelled: 'Cancelled',
    differentVersion: 'The host runs a different version of Sudowars. Reload both devices.',
    invalidRequest: 'Invalid request.',
    roomFull: 'This room is full.',
    puzzleUnavailable: 'That puzzle type is not available.',
    generatorFailed: 'The puzzle generator failed to load.',
  },
};

export type Messages = typeof en;
