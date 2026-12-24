import { memo } from 'preact/compat';
import type { Layout } from '../engine/layout';

/** Grid lines for any board shape: thin between cells, thick around boxes, regions and the outline. */
export const Lines = memo(function Lines({ L, thumb }: { L: Layout; thumb?: boolean }) {
  let thin = '';
  let thick = '';
  let shade = '';
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= L.height || c >= L.width ? -1 : L.at[r * L.width + c]);
  for (let r = 0; r <= L.height; r++)
    for (let c = 0; c <= L.width; c++) {
      const here = at(r, c);
      const edge = (other: number, d: string) => {
        if (here < 0 && other < 0) return;
        if (here < 0 || other < 0 || L.box[here] !== L.box[other]) thick += d;
        else thin += d;
      };
      edge(at(r - 1, c), `M${c} ${r}h1`);
      edge(at(r, c - 1), `M${c} ${r}v1`);
      if (thumb && here >= 0 && L.shaded[here]) shade += `M${c} ${r}h1v1h-1z`;
    }
  return (
    <svg class={thumb ? 'lines thumb' : 'lines'} viewBox={`0 0 ${L.width} ${L.height}`} aria-hidden="true">
      {shade && <path class="shade" d={shade} />}
      <path class="thin" d={thin} />
      <path class="thick" d={thick} />
    </svg>
  );
});
