import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { Code } from './common';
import { askToLeaveRoom } from './leaving';
import { go } from './router';
import { lastRoom, leaveRoom, resumeRoom, room, type RoomRecord } from './session';

/** Offers the way back to a room that was left without leaving it: another page, a closed tab, a killed app. */
export function ReturnToRoom() {
  const [last, setLast] = useState<RoomRecord | null>(null);
  const r = room.value;
  useEffect(() => {
    let live = true;
    if (r) setLast(null);
    else void lastRoom().then((x) => live && setLast(x));
    return () => { live = false; };
  }, [r]);
  const code = r?.code ?? last?.code;
  if (!r && !last) return null;
  const status = r?.client.status.value;
  if (status === 'refused') return null;
  if (status === 'closed') return (
    <div class="notice return">
      <p role="status">{t().room.closedByHost}</p>
      <div class="row"><button type="button" class="btn quiet" onClick={leaveRoom}>{t().common.close}</button></div>
    </div>
  );
  const hosting = !!(r?.host ?? last?.host);
  const leave = () => askToLeaveRoom({ hosting, code: code ?? '', last, then: () => setLast(null) });
  return (
    <div class="notice return">
      <p>{(hosting ? t().room.hosting : t().room.stillIn)(code && <Code>{code}</Code>)}</p>
      <div class="row">
        <button type="button" class="btn primary" onClick={() => { if (r || resumeRoom(last!)) go('room'); }}>{t().room.return}</button>
        <button type="button" class="btn quiet" onClick={leave}>{hosting ? t().room.close : t().room.leave}</button>
      </div>
    </div>
  );
}
