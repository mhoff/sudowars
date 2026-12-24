import { useEffect, useState } from 'preact/hooks';
import type { LicenseEntry } from '../../scripts/licenses';

/** Copyright notices of everything that ships with the app. Collected by scripts/licenses.ts. */
export function Licenses() {
  const [list, setList] = useState<LicenseEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('./licenses.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(setList, () => setFailed(true));
  }, []);
  return (
    <main class="page narrow">
      <section>
        <h2>Third-party licenses</h2>
        <p>Sudowars is built with the open source packages and fonts below. Open one to read its license.</p>
        {failed && <p class="error" role="alert">The list could not be loaded. Check your connection and reload the page.</p>}
        {!list && !failed && <p class="muted">Loading…</p>}
        {list?.map((e) => (
          <details key={e.packages[0]} class="license">
            <summary>{e.packages.join(', ')} <small>{e.license}</small></summary>
            <pre>{e.text}</pre>
          </details>
        ))}
        <a class="btn" href="#/settings">Back to settings</a>
      </section>
    </main>
  );
}
