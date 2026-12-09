// Words and numbers for the model-run pages.
import type { RunImage, RunStatus, RunSummary } from '@/types/inferenceRuns';

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  pending: 'Waiting for an executor',
  running: 'Running',
  completed: 'Finished',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

/** "Agent gpu-1, GPU, onnxruntime 1.26.0" — what ran it, once known. */
export function whereText(run: Pick<RunSummary, 'where' | 'runtime'>): string {
  const rt = run.runtime ?? {};
  const label = rt.executor === 'agent' && rt.agent ? `Agent ${rt.agent}` : run.where.label;
  const device = rt.device === 'cuda' ? 'GPU' : rt.device === 'cpu' ? 'CPU' : rt.device;
  return [label, device, rt.onnxruntime ? `onnxruntime ${rt.onnxruntime}` : null].filter(Boolean).join(', ');
}

export const pct = (value: number | null | undefined, digits = 0) =>
  value == null ? '—' : `${(value * 100).toFixed(digits)}%`;

export function duration(from: string | null, to: string | null): string | null {
  if (!from) return null;
  const s = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${s % 60} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** How one image did, in words. */
export function imageVerdict(img: RunImage): string {
  if (img.error) return img.error;
  if (!img.ran) return 'Not run yet';
  if (img.tp == null) return img.predictions.length ? `${img.predictions.length} boxes, no ground truth` : 'No boxes, no ground truth';
  const parts: string[] = [];
  if (img.tp) parts.push(`${img.tp} correct`);
  if (img.fp) parts.push(`${img.fp} false`);
  if (img.fn) parts.push(`${img.fn} missed`);
  return parts.join(', ') || 'Nothing found';
}
