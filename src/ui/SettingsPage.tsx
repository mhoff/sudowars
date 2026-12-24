import { useState } from 'preact/hooks';
import { DEFAULT_BROKER, settings, updateBroker, updateSettings } from '../game/settings';
import { Segmented, Toggle } from './common';

/** Keeps invalid input in the field and saves only what is valid. */
function UrlList(p: { label: string; hint: string; value: string[]; test: RegExp; multiline?: boolean; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(p.value.join('\n'));
  const lines = text.split(/\s+/).filter(Boolean);
  const wrong = lines.find((l) => !p.test.test(l));
  const props = {
    value: text, spellcheck: false, 'aria-invalid': !!wrong,
    onInput: (e: { currentTarget: { value: string } }) => {
      setText(e.currentTarget.value);
      const next = e.currentTarget.value.split(/\s+/).filter(Boolean);
      if (next.every((l) => p.test.test(l))) p.onChange(next);
    },
  };
  return (
    <label class="field">{p.label}
      {p.multiline ? <textarea rows={3} {...props} /> : <input type="text" inputMode="url" {...props} />}
      {wrong ? <small class="error">Not saved: “{wrong}” is not a valid address.</small> : <small>{p.hint}</small>}
    </label>
  );
}

const WS = /^wss?:\/\/[^\s/]+/;
const RELAYS = [
  { kind: 'nostr', label: 'Nostr relays', hint: 'One address per line, starting with wss://' },
  { kind: 'mqtt', label: 'MQTT brokers', hint: 'One WebSocket address per line, starting with wss://' },
  { kind: 'torrent', label: 'BitTorrent trackers', hint: 'One WebSocket address per line, starting with wss://' },
] as const;

export function SettingsPage() {
  const s = settings.value;
  const b = s.broker;
  return (
    <main class="page narrow">
      <section>
        <h2>Playing</h2>
        <Toggle label="Mark mistakes right away" hint="When off, only repeated digits are marked." checked={s.showMistakes} onChange={(showMistakes) => updateSettings({ showMistakes })} />
        <Toggle label="Tidy up notes" hint="Placing a digit removes it from notes in the same row, column and box." checked={s.tidyNotes} onChange={(tidyNotes) => updateSettings({ tidyNotes })} />
        <Toggle label="Pick the digit first" hint="Choose a digit, then tap every cell it goes in." checked={s.digitFirst} onChange={(digitFirst) => updateSettings({ digitFirst })} />
        <Segmented label="Appearance" value={s.theme} options={[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={(theme) => updateSettings({ theme })} />
      </section>
      <section>
        <h2>Servers</h2>
        <p class="muted">Used by the connection type you choose under <a href="#/multi">With others</a>. Leave a field empty for the public servers. Invite links include your addresses.</p>
        <UrlList label="PeerJS server" hint="Example: https://example.org:9000/sudowars" value={b.peerServer ? [b.peerServer] : []} test={/^https?:\/\/[^\s/]+/} onChange={([peerServer = '']) => updateBroker({ peerServer })} />
        {RELAYS.map(({ kind, label, hint }) => (
          <UrlList key={kind} label={label} multiline hint={hint} value={b.relays[kind]} test={WS} onChange={(v) => updateBroker({ relays: { ...settings.value.broker.relays, [kind]: v } })} />
        ))}
          <details>
            <summary>Firewall traversal</summary>
            <UrlList key="stun" label="STUN servers" multiline hint="Help devices on different networks find each other. Not needed on a shared network." value={b.stun} test={/^stuns?:[^\s]+/} onChange={(stun) => updateBroker({ stun })} />
            <UrlList key="turn" label="TURN server" hint="Relays traffic when a direct connection is impossible. Example: turn:example.org:3478" value={b.turnUrl ? [b.turnUrl] : []} test={/^turns?:[^\s]+/} onChange={([turnUrl = '']) => updateBroker({ turnUrl })} />
            <label class="field">TURN user name<input type="text" autocomplete="off" value={b.turnUser} onInput={(e) => updateBroker({ turnUser: e.currentTarget.value })} /></label>
            <label class="field">TURN password<input type="password" autocomplete="off" value={b.turnPass} onInput={(e) => updateBroker({ turnPass: e.currentTarget.value })} /><small>Stored on this device and never put in invite links.</small></label>
          </details>
        <button type="button" class="btn" onClick={() => { updateBroker({ ...DEFAULT_BROKER, kind: b.kind }); location.reload(); }}>Reset servers</button>
      </section>
      <section>
        <h2>Keyboard</h2>
        <dl class="keys">
          <dt>Arrows</dt><dd>Move</dd><dt>1–9, A–G</dt><dd>Enter a digit</dd><dt>Shift + digit</dt><dd>Enter a note</dd>
          <dt>N or Space</dt><dd>Switch notes on or off</dd><dt>Backspace</dt><dd>Erase</dd><dt>H</dt><dd>Hint</dd><dt>Ctrl + Z, Ctrl + Y</dt><dd>Undo, redo</dd>
        </dl>
      </section>
      <section>
        <h2>About</h2>
        <p>Sudowars is open source under the MIT License. © 2026 Michael Hoff</p>
        <a href="https://github.com/mhoff/sudowars" target="_blank" rel="noreferrer">Source code on GitHub</a>
        <a href="#/licenses">Third-party licenses</a>
      </section>
    </main>
  );
}
