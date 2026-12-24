import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { BackTitle } from './common';
import { go } from './router';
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
        <BackTitle label={t().licenses.back} onBack={() => go('settings')}>{t().licenses.title}</BackTitle>
        <p>{t().licenses.body}</p>
        {failed && <p class="error" role="alert">{t().licenses.failed}</p>}
        {!list && !failed && <p class="muted">{t().licenses.loading}</p>}
        {list?.map((e) => (
          <details key={e.packages[0]} class="license">
            <summary>{e.packages.join(', ')} <small>{e.license}</small></summary>
            <pre lang="en">{e.text}</pre>
          </details>
        ))}
      </section>
    </main>
  );
}
