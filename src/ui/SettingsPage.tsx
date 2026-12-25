import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { OUTDATED } from '../game/board';
import { DEFAULT_BROKER, settings, updateBroker, updateSettings, type Settings } from '../game/settings';
import { deviceLanguage, LANGUAGES, t, type Language } from '../i18n';
import { InstallButton } from './Install';
import { THEMES } from '../game/themes';
import { route } from './router';
import { chooseTheme, dropLinkedTheme, linkedTheme, theme } from './theme';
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
      {wrong ? <small class="error">{t().settings.notSaved(wrong)}</small> : <small>{p.hint}</small>}
    </label>
  );
}

const WS = /^wss?:\/\/[^\s/]+/;
const RELAYS = ['nostr', 'mqtt', 'torrent'] as const;
const languages = Object.keys(LANGUAGES) as Language[];

export function SettingsPage() {
  const s = settings.value;
  const b = s.broker;
  const text = t().settings;
  const device = deviceLanguage.value;
  // The link next to the connection types leads straight to the servers.
  const wanted = route.value.query.has('servers');
  const servers = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (wanted) servers.current?.scrollIntoView(); }, [wanted]);
  return (
    <main class="page narrow">
      <section>
        <h2>{text.display}</h2>
        <Segmented<Settings['language']> label={text.language} value={s.language in LANGUAGES ? s.language : 'auto'} onChange={(language) => updateSettings({ language })}
          options={[
            { value: 'auto', label: <span>{text.automaticLanguage(<span lang={device}>{LANGUAGES[device].name}</span>)}</span> },
            ...languages.map((l) => ({ value: l, label: LANGUAGES[l].name, lang: l })),
          ]} />
        <Segmented label={text.appearance} value={theme.value} options={THEMES.map((v) => ({ value: v, label: text.themes[v] }))} onChange={chooseTheme} />
        {linkedTheme.value && linkedTheme.value !== s.theme && (
          <div class="notice linked">
            <p>{text.linkedTheme}</p>
            <button type="button" class="link" onClick={() => chooseTheme(theme.value)}>{text.keepTheme}</button>
            <button type="button" class="link" onClick={dropLinkedTheme}>{text.ownTheme}</button>
          </div>
        )}
      </section>
      <section>
        <h2>{text.playing}</h2>
        <Toggle label={text.showMistakes} hint={text.showMistakesHint} checked={s.showMistakes} onChange={(showMistakes) => updateSettings({ showMistakes })} />
        <Segmented label={text.outdated} hint={text.outdatedHint} value={s.outdated} options={OUTDATED.map((v) => ({ value: v, label: text.outdatedOptions[v] }))} onChange={(outdated) => updateSettings({ outdated })} />
        <Toggle label={text.digitFirst} hint={text.digitFirstHint} checked={s.digitFirst} onChange={(digitFirst) => updateSettings({ digitFirst })} />
        <p><small>{text.roomsDecide}</small></p>
      </section>
      <details class="servers" ref={servers} open={wanted}>
        <summary><h2>{text.servers}</h2></summary>
        <div>
        <p class="muted">{text.serversBody((label) => <a href="#/multi">{label}</a>)}</p>
        <UrlList label={text.peerServer} hint={text.example('https://example.org:9000/sudowars')} value={b.peerServer ? [b.peerServer] : []} test={/^https?:\/\/[^\s/]+/} onChange={([peerServer = '']) => updateBroker({ peerServer })} />
        {RELAYS.map((kind) => (
          <UrlList key={kind} label={text.relays[kind]} multiline hint={kind === 'nostr' ? text.relayHint : text.socketHint} value={b.relays[kind]} test={WS} onChange={(v) => updateBroker({ relays: { ...settings.value.broker.relays, [kind]: v } })} />
        ))}
        <h3>{text.firewall}</h3>
        <UrlList key="stun" label={text.stun} multiline hint={text.stunHint} value={b.stun} test={/^stuns?:[^\s]+/} onChange={(stun) => updateBroker({ stun })} />
        <UrlList key="turn" label={text.turn} hint={text.turnHint('turn:example.org:3478')} value={b.turnUrl ? [b.turnUrl] : []} test={/^turns?:[^\s]+/} onChange={([turnUrl = '']) => updateBroker({ turnUrl })} />
        <label class="field">{text.turnUser}<input type="text" autocomplete="off" value={b.turnUser} onInput={(e) => updateBroker({ turnUser: e.currentTarget.value })} /></label>
        <label class="field">{text.turnPass}<input type="password" autocomplete="off" value={b.turnPass} onInput={(e) => updateBroker({ turnPass: e.currentTarget.value })} /><small>{text.turnPassHint}</small></label>
        <button type="button" class="btn" onClick={() => { updateBroker({ ...DEFAULT_BROKER, kind: b.kind }); location.reload(); }}>{text.reset}</button>
        </div>
      </details>
      <section>
        <h2>{text.keyboard}</h2>
        <dl class="keys">{text.keys.map(([key, does]) => <Fragment key={key}><dt>{key}</dt><dd>{does}</dd></Fragment>)}</dl>
      </section>
      <section>
        <h2>{text.about}</h2>
        <p>{text.localFirst}</p>
        <p>{text.license} © 2026 Michael Hoff</p>
        <a href="https://github.com/mhoff/sudowars" target="_blank" rel="noreferrer">{text.source}</a>
        <a href="#/licenses">{text.licenses}</a>
        <p><small>{text.dotaCredits}</small></p>
        <InstallButton />
      </section>
    </main>
  );
}
