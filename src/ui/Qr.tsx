import { useEffect, useRef, useState } from 'preact/hooks';

export function Qr({ text }: { text: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    void import('qrcode').then((q) => q.toString(text, { type: 'svg', errorCorrectionLevel: 'L', margin: 2 })).then((s) => live && setSvg(s), () => live && setSvg(''));
    return () => { live = false; };
  }, [text]);
  return svg ? <div class="qr" role="img" aria-label="QR code with the invite" dangerouslySetInnerHTML={{ __html: svg }} /> : null;
}

interface Detector { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }
declare global { interface Window { BarcodeDetector?: new (o: { formats: string[] }) => Detector } }

/** Camera scanning where the browser has it built in (Chrome on Android and macOS, among others). */
export function ScanButton({ onScan }: { onScan: (text: string) => void }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    let stream: MediaStream | undefined;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!live) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const det = new window.BarcodeDetector!({ formats: ['qr_code'] });
        while (live) {
          const [hit] = await det.detect(v);
          if (hit && live) { onScan(hit.rawValue); setOn(false); return; }
          await new Promise((r) => setTimeout(r, 200));
        }
      } catch { if (live) { setError('The camera could not be opened.'); setOn(false); } }
    })();
    return () => { live = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]);
  if (!window.BarcodeDetector) return null;
  return (
    <>
      <button type="button" class="btn" onClick={() => { setError(''); setOn(!on); }}>{on ? 'Stop camera' : 'Scan QR code'}</button>
      {on && <video ref={video} class="scan" playsInline muted />}
      {error && <p class="error">{error}</p>}
    </>
  );
}
