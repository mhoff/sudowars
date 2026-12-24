import { useEffect, useState } from 'preact/hooks';
import { askToLeaveRoom } from './leaving';
import { go } from './router';
import { lastRoom, resumeRoom, room, type RoomRecord } from './session';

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
  const hosting = !!(r?.host ?? last?.host);
  const leave = () => askToLeaveRoom({ hosting, code: code ?? '', last, then: () => setLast(null) });
  return (
    <div class="notice return">
      <p>{hosting ? 'You are hosting' : 'You are still in'} {code ? <>room <span class="code">{code}</span></> : 'a match'}.</p>
      <div class="row">
        <button type="button" class="btn primary" onClick={() => { if (r || resumeRoom(last!)) go('room'); }}>Return</button>
        <button type="button" class="btn quiet" onClick={leave}>{hosting ? 'Close room' : 'Leave room'}</button>
      </div>
    </div>
  );
}
