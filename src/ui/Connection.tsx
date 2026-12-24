import { t } from '../i18n';
import type { Trouble } from '../match/client';

type State = 'fine' | 'broken' | 'unknown';

/** What is known about each device, and about the server's line to either side. */
const KNOWN: Record<Trouble | '', { you: State; server: State; host: State; near: State; far: State }> = {
  '': { you: 'unknown', server: 'unknown', host: 'unknown', near: 'unknown', far: 'unknown' },
  offline: { you: 'broken', server: 'unknown', host: 'unknown', near: 'broken', far: 'unknown' },
  broker: { you: 'fine', server: 'broken', host: 'unknown', near: 'broken', far: 'unknown' },
  host: { you: 'fine', server: 'fine', host: 'broken', near: 'fine', far: 'broken' },
};

const Stop = ({ x, y, state, label, beside }: { x: number; y: number; state: State; label: string; beside?: boolean }) => (
  <g class={state}>
    <circle cx={x} cy={y} r="8" />
    {state === 'fine' && <path d={`M${x - 3.6} ${y + 0.2}l2.6 2.6 4.7-5.3`} />}
    {state === 'broken' && <path d={`M${x - 3} ${y - 3}l6 6m0-6l-6 6`} />}
    <text x={beside ? x + 14 : x} y={beside ? y + 1 : y + 22} text-anchor={beside ? 'start' : 'middle'}>{label}</text>
  </g>
);

/**
 * How the devices are connected, with the culprit marked. The match runs over the direct line at the
 * bottom; the server above only helps the two find each other, which is needed to get that line back.
 * Only a picture of the text next to it, so screen readers skip it.
 */
export function Triangle({ trouble, hosting = false }: { trouble: Trouble | ''; hosting?: boolean }) {
  const text = t().connection;
  const { you, server, host, near, far } = KNOWN[trouble];
  return (
    <svg class={trouble ? 'triangle' : 'triangle searching'} viewBox="0 0 220 74" aria-hidden="true">
      <path class={`direct ${trouble ? 'broken' : 'unknown'}`} d="M43 48H177" />
      <path class={`helper ${near}`} d="M41 41L98 15" />
      <path class={`helper ${far}`} d="M179 41L122 15" />
      <Stop x={32} y={48} state={you} label={text.you} />
      <Stop x={110} y={11} state={server} label={text.server} beside />
      <Stop x={188} y={48} state={host} label={hosting ? text.others : text.host} />
    </svg>
  );
}

/** Shown to a guest while the way back to the room is being looked for. */
export const Reconnecting = ({ trouble }: { trouble: Trouble | '' }) => (
  <><Triangle trouble={trouble} />{trouble ? t().connection.trouble[trouble] : t().connection.reconnecting}</>
);

export const HostOffline = () => <><Triangle trouble="offline" hosting />{t().connection.hostOffline}</>;
