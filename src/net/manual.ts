import type { BrokerConfig } from '../game/settings';
import { iceServers } from './ice';
import { Link } from './link';

/**
 * Pairing without any broker: the two devices swap one code each, by QR, chat
 * or cable. Works offline when both share a network, including a phone hotspot
 * or Bluetooth tethering.
 */

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function encodeSignal(d: RTCSessionDescriptionInit): Promise<string> {
  const raw = new TextEncoder().encode((d.type === 'offer' ? 'O' : 'A') + d.sdp);
  const zip = await pipe(raw, new CompressionStream('deflate-raw'));
  return btoa(String.fromCharCode(...zip)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function decodeSignal(code: string, expected: 'offer' | 'answer'): Promise<RTCSessionDescriptionInit> {
  let text: string;
  try {
    // Accept a whole invite link as well as the bare code.
    const bare = (code.match(/[?&]offer=([\w-]+)/)?.[1] ?? code).replace(/\s+/g, '');
    const bin = atob(bare.replaceAll('-', '+').replaceAll('_', '/'));
    text = new TextDecoder().decode(await pipe(Uint8Array.from(bin, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')));
  } catch {
    throw new Error('That code is incomplete. Copy all of it and try again.');
  }
  const type = text[0] === 'O' ? 'offer' : 'answer';
  if (type !== expected) throw new Error(expected === 'offer' ? 'That is a reply code. Paste the invite code from the host.' : 'That is an invite code. Paste the reply code from the other player.');
  return { type, sdp: text.slice(1) };
}

function gathered(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && resolve());
    setTimeout(resolve, 4000); // offline STUN lookups can hang; local addresses are enough
  });
}

function wrap(pc: RTCPeerConnection, dc: RTCDataChannel): Promise<Link> {
  const link = new Link((m) => dc.send(JSON.stringify(m)), () => pc.close());
  dc.onmessage = (e) => link.receive(JSON.parse(e.data));
  dc.onclose = () => link.close();
  return new Promise((resolve, reject) => {
    dc.onopen = () => resolve(link);
    if (dc.readyState === 'open') resolve(link);
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState !== 'failed') return;
      link.close();
      reject(new Error('The devices could not reach each other. Put both on the same network and try again.'));
    });
  });
}

export interface Invite {
  code: string;
  accept(reply: string): Promise<Link>;
  cancel(): void;
}

export async function createInvite(cfg: BrokerConfig): Promise<Invite> {
  const pc = new RTCPeerConnection({ iceServers: iceServers(cfg) });
  const link = wrap(pc, pc.createDataChannel('sudowars'));
  link.catch(() => {});
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return {
    code: await encodeSignal(pc.localDescription!),
    async accept(reply) {
      await pc.setRemoteDescription(await decodeSignal(reply, 'answer'));
      return link;
    },
    cancel: () => pc.close(),
  };
}

export async function answerInvite(cfg: BrokerConfig, offer: string): Promise<{ code: string; link: Promise<Link>; cancel(): void }> {
  const remote = await decodeSignal(offer, 'offer');
  const pc = new RTCPeerConnection({ iceServers: iceServers(cfg) });
  const link = new Promise<Link>((resolve, reject) => {
    pc.ondatachannel = (e) => wrap(pc, e.channel).then(resolve, reject);
  });
  link.catch(() => {});
  await pc.setRemoteDescription(remote);
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { code: await encodeSignal(pc.localDescription!), link, cancel: () => pc.close() };
}
