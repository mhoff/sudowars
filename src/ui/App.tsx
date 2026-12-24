import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';
import { t } from '../i18n';
import { ConfirmDialog } from './common';
import { Home } from './Home';
import { Licenses } from './Licenses';
import { Join, Multi } from './Multi';
import { RoomPage } from './Room';
import { route } from './router';
import { room } from './session';
import { SettingsPage } from './SettingsPage';
import { Solo } from './Solo';

const updateReady = signal(false);
const applyUpdate = registerSW({ onNeedRefresh: () => (updateReady.value = true) });

export function App() {
  const { page, id } = route.value;
  const multi = page === 'multi' || page === 'join' || page === 'room';
  const settings = page === 'settings' || page === 'licenses';
  const inMatch = page === 'play' || (page === 'room' && !!room.value?.client.state.value?.puzzle);
  const tab = (href: string, label: string, on: boolean) => <a href={href} aria-current={on ? 'page' : undefined}>{label}</a>;
  return (
    <>
      <header class={inMatch ? 'top compact' : 'top'}>
        <h1><a href="#/"><img src="./icon.svg" alt="" width="32" height="32" />Sudowars</a></h1>
        <nav>
          {tab('#/', t().nav.solo, !multi && !settings)}
          {tab(room.value ? '#/room' : '#/multi', t().nav.multi, multi)}
          {tab('#/settings', t().nav.settings, settings)}
        </nav>
      </header>
      {updateReady.value && !inMatch && !room.value && (
        <p class="notice update">{t().update.ready} <button type="button" class="link" onClick={() => applyUpdate(true)}>{t().update.apply}</button></p>
      )}
      {page === 'play' ? <Solo id={id} /> : page === 'multi' ? <Multi /> : page === 'join' ? <Join /> : page === 'room' ? <RoomPage /> : page === 'settings' ? <SettingsPage /> : page === 'licenses' ? <Licenses /> : <Home />}
      <ConfirmDialog />
    </>
  );
}
