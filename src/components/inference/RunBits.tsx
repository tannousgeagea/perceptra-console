// Shared pieces of the model-run pages: status, where it ran, and boxes drawn over an image.
import { CheckCircle2, CircleDashed, Loader2, XCircle, Ban } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RunImage, RunStatus } from '@/types/inferenceRuns';
import { RUN_STATUS_LABEL } from './runFormat';

export function RunStatusMark({ status, className }: { status: RunStatus; className?: string }) {
  const Icon = { pending: CircleDashed, running: Loader2, completed: CheckCircle2, failed: XCircle, cancelled: Ban }[status];
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5',
      status === 'completed' && 'text-emerald-700 dark:text-emerald-400',
      status === 'failed' && 'text-rose-600 dark:text-rose-400',
      (status === 'pending' || status === 'cancelled') && 'text-muted-foreground',
      className,
    )}>
      <Icon className={cn('h-4 w-4 shrink-0', status === 'running' && 'animate-spin')} aria-hidden />
      {RUN_STATUS_LABEL[status]}
    </span>
  );
}

// Box colours: correct (emerald), false detection (rose), missed ground truth (amber, dashed),
// matched ground truth (sky, dashed, thin), unscored prediction (violet). Every box also carries a tag.
type BoxKind = 'correct' | 'false' | 'unscored' | 'truth' | 'missed';
const BOX: Record<BoxKind, { border: string; tag: string }> = {
  correct: { border: 'border-2 border-emerald-500', tag: 'bg-emerald-600 text-white' },
  false: { border: 'border-2 border-rose-500', tag: 'bg-rose-600 text-white' },
  unscored: { border: 'border-2 border-violet-500', tag: 'bg-violet-600 text-white' },
  truth: { border: 'border border-dashed border-sky-400', tag: 'bg-sky-600 text-white' },
  missed: { border: 'border-2 border-dashed border-amber-400', tag: 'bg-amber-500 text-black' },
};

interface Box { kind: BoxKind; bbox: number[]; tag: string; key: string }

function boxesOf(img: RunImage, showPredictions: boolean, showTruth: boolean): Box[] {
  const out: Box[] = [];
  if (showTruth) {
    img.truth.forEach((t, i) => {
      // A matched truth box sits under its prediction: only its outline, no second tag
      out.push({ kind: t.matched ? 'truth' : 'missed', bbox: t.bbox, key: `t${i}`,
                 tag: t.matched ? '' : `${t.class_name}, missed` });
    });
  }
  if (showPredictions) {
    img.predictions.forEach((p, i) => {
      const kind: BoxKind = !img.has_truth ? 'unscored' : p.match != null ? 'correct' : 'false';
      out.push({ kind, bbox: p.bbox, key: `p${i}`,
                 tag: `${p.class_name} ${Math.round(p.confidence * 100)}%${kind === 'false' ? ', false' : ''}` });
    });
  }
  return out;
}

export function RunImageView({ img, showPredictions, showTruth, large = false }: {
  img: RunImage; showPredictions: boolean; showTruth: boolean; large?: boolean;
}) {
  const ratio = img.width && img.height ? `${img.width} / ${img.height}` : '4 / 3';
  return (
    <div className="relative w-full overflow-hidden rounded-md bg-muted" style={{ aspectRatio: ratio }}>
      {img.url ? (
        <img src={img.url} alt={img.name} loading="lazy" className="absolute inset-0 h-full w-full object-fill" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">No preview</span>
      )}
      <div className="pointer-events-none absolute inset-0">
        {boxesOf(img, showPredictions, showTruth).map((b) => {
          const [x1, y1, x2, y2] = b.bbox;
          // Prediction tags above the box, ground-truth tags below it, so the two never cover each other;
          // inside the box when it touches that edge of the image
          const below = b.kind === 'missed' || b.kind === 'truth';
          const place = below
            ? (y2 > 0.94 ? 'bottom-0' : large ? '-bottom-5' : '-bottom-4')
            : (y1 < 0.06 ? 'top-0' : large ? '-top-5' : '-top-4');
          return (
            <div
              key={b.key}
              className={cn('absolute', BOX[b.kind].border)}
              style={{ left: `${x1 * 100}%`, top: `${y1 * 100}%`, width: `${(x2 - x1) * 100}%`, height: `${(y2 - y1) * 100}%` }}
            >
              {b.tag && (
                <span className={cn(
                  'absolute left-0 max-w-[16rem] truncate rounded-sm px-1 font-medium leading-tight',
                  large ? 'text-xs' : 'text-[10px]',
                  place,
                  BOX[b.kind].tag,
                )}>
                  {b.tag}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BoxLegend({ scored }: { scored: boolean }) {
  const items: [BoxKind, string][] = scored
    ? [['correct', 'Correct'], ['false', 'False detection'], ['missed', 'Missed (ground truth)'], ['truth', 'Ground truth, found']]
    : [['unscored', 'Prediction'], ['truth', 'Ground truth']];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Box colours">
      {items.map(([kind, label]) => (
        <li key={kind} className="inline-flex items-center gap-1.5">
          <span className={cn('inline-block h-3 w-4 rounded-[2px]', BOX[kind].border)} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
