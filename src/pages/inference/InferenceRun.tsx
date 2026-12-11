// /projects/:projectId/inference/:jobId — one model run: progress, where it ran, scores,
// and each image's boxes next to its ground truth. The confidence can be raised here
// (everything is re-scored on the server); lowering it below the run's needs a new run.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Square } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ConfirmAction } from '@/components/fleet/ConfirmAction';
import { dateTime, plural } from '@/components/fleet/format';
import { BoxLegend, RunImageView, RunStatusMark } from '@/components/inference/RunBits';
import { duration, imageVerdict, pct, whereText } from '@/components/inference/runFormat';
import { Button } from '@/components/ui/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/ui/dialog';
import { Label } from '@/components/ui/ui/label';
import { Progress } from '@/components/ui/ui/progress';
import { Skeleton } from '@/components/ui/ui/skeleton';
import { Slider } from '@/components/ui/ui/slider';
import { Switch } from '@/components/ui/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/ui/toggle-group';
import { useCancelRun, useInferenceRun, useRunImages } from '@/hooks/useInferenceRuns';
import { useProjectPermissions } from '@/hooks/usePermissions';
import { cn } from '@/lib/utils';
import { isActiveRun, type RunImage, type RunImageFilter, type RunScores } from '@/types/inferenceRuns';

const PAGE = 24;

const FILTERS: { value: RunImageFilter; label: string; needsTruth?: boolean }[] = [
  { value: 'all', label: 'All' },
  { value: 'mistakes', label: 'With mistakes', needsTruth: true },
  { value: 'missed', label: 'Missed objects', needsTruth: true },
  { value: 'false', label: 'False detections', needsTruth: true },
  { value: 'no_truth', label: 'No ground truth' },
  { value: 'failed', label: 'Failed' },
];

function Score({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{hint}</dd>
    </div>
  );
}

function Scores({ s, at }: { s: RunScores; at: number }) {
  if (s.ran === 0) return null;
  const classes = Object.entries(s.boxes_by_class);
  return (
    <section aria-labelledby="run-scores" className="space-y-4 rounded-lg border p-4">
      <h2 id="run-scores" className="text-lg font-semibold">How it did</h2>
      {s.scored > 0 ? (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
            <Score label="Precision" value={pct(s.precision, 1)} hint="of its boxes were right" />
            <Score label="Recall" value={pct(s.recall, 1)} hint="of the objects were found" />
            <Score label="F1" value={pct(s.f1_score, 1)} hint="both together" />
            <Score label="Correct" value={String(s.tp)} hint="boxes matching an object" />
            <Score label="False" value={String(s.fp)} hint="boxes on nothing, or the wrong class" />
            <Score label="Missed" value={String(s.fn)} hint="objects without a box" />
          </dl>
          <p className="text-xs text-muted-foreground">
            Scored on the {plural(s.scored, 'image')} with ground truth (boxes drawn, imported or approved), keeping
            boxes at {pct(at)} or more. A box counts as correct when it overlaps an object of the same class by at
            least half (IoU 0.5), as in model comparisons.
            {s.ran - s.failed - s.scored > 0 && ` ${plural(s.ran - s.failed - s.scored, 'image')} without ground truth ${s.ran - s.failed - s.scored === 1 ? 'is' : 'are'} shown but not scored.`}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          None of these images has ground truth (boxes drawn, imported or approved), so there is nothing to score
          against. Its boxes are shown below.
        </p>
      )}
      {classes.length > 0 && (
        <p className="text-sm">
          <span className="text-muted-foreground">{plural(s.boxes, 'box', 'boxes')} at {pct(at)} or more: </span>
          {classes.map(([name, n]) => `${name} ${n}`).join(', ')}
        </p>
      )}
    </section>
  );
}

function ImageCard({ img, showPredictions, showTruth, onOpen }: {
  img: RunImage; showPredictions: boolean; showTruth: boolean; onOpen: () => void;
}) {
  const bad = img.error || (img.fp ?? 0) > 0 || (img.fn ?? 0) > 0;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group w-full space-y-2 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RunImageView img={img} showPredictions={showPredictions} showTruth={showTruth} />
        <div className="min-w-0 px-1 pb-1">
          <p className="truncate text-sm font-medium">{img.name}</p>
          <p className={cn('truncate text-xs', bad ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground')}>
            {imageVerdict(img)}
          </p>
        </div>
      </button>
    </li>
  );
}

function ImageDetail({ img, projectId, showPredictions, showTruth, onClose }: {
  img: RunImage | null; projectId: string; showPredictions: boolean; showTruth: boolean; onClose: () => void;
}) {
  return (
    <Dialog open={!!img} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        {img && (
          <>
            <DialogHeader>
              <DialogTitle className="truncate">{img.name}</DialogTitle>
              <DialogDescription>{imageVerdict(img)}</DialogDescription>
            </DialogHeader>
            <RunImageView img={img} showPredictions={showPredictions} showTruth={showTruth} large />
            <div className="grid gap-6 text-sm md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-medium">Predictions <span className="font-normal text-muted-foreground">{img.predictions.length}</span></h3>
                {img.predictions.length === 0 ? (
                  <p className="text-muted-foreground">{img.error ? 'The image failed.' : 'No box at this confidence.'}</p>
                ) : (
                  <ul className="divide-y rounded-md border">
                    {img.predictions.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 px-3 py-1.5">
                        <span className="truncate">{p.class_name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {pct(p.confidence)}
                          {img.has_truth && (p.match != null
                            ? <span className="ml-2 text-emerald-700 dark:text-emerald-400">correct, IoU {p.iou?.toFixed(2)}</span>
                            : <span className="ml-2 text-rose-600 dark:text-rose-400">false</span>)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="space-y-2">
                <h3 className="font-medium">Ground truth <span className="font-normal text-muted-foreground">{img.truth.length}</span></h3>
                {img.truth.length === 0 ? (
                  <p className="text-muted-foreground">None: nothing drawn, imported or approved on this image.</p>
                ) : (
                  <ul className="divide-y rounded-md border">
                    {img.truth.map((t, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 px-3 py-1.5">
                        <span className="truncate">{t.class_name}</span>
                        <span className={cn('shrink-0', t.matched ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400')}>
                          {t.matched ? 'found' : 'missed'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <Link to={`/projects/${projectId}/images/${img.image_id}`} className="text-sm text-primary hover:underline">
              Open in the annotator
            </Link>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function InferenceRun() {
  const { projectId, jobId } = useParams<{ projectId: string; jobId: string }>();
  // The slider moves `draft`; the server re-scores once it's let go
  const [draft, setDraft] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<number | undefined>(undefined);
  const [show, setShow] = useState<RunImageFilter>('all');
  const [offset, setOffset] = useState(0);
  const [showPredictions, setShowPredictions] = useState(true);
  const [showTruth, setShowTruth] = useState(true);
  const [openImage, setOpenImage] = useState<RunImage | null>(null);

  const { data: run, isLoading, error } = useInferenceRun(projectId, jobId, confidence);
  const live = !!run && isActiveRun(run.status);
  const images = useRunImages(projectId, jobId, { show, confidence, limit: PAGE, offset }, live);
  const cancel = useCancelRun(projectId, jobId);
  const canEdit = useProjectPermissions(projectId).can('edit');

  useEffect(() => setOffset(0), [show, confidence]);

  const back = (
    <Link to={`/projects/${projectId}/inference`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden />Model runs
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (error || !run) {
    return (
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        {back}
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          {error instanceof Error ? error.message : 'Run not found'}.
        </p>
      </div>
    );
  }

  const name = `${run.model_name} ${run.version_name}`;
  const at = run.scored_at;
  const sliderValue = draft ?? at;
  const total = images.data?.total ?? 0;
  const took = duration(run.started_at, run.completed_at);
  const scored = run.scores.scored > 0;

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <div className="space-y-3">
        {back}
        <PageHeader
          title={`${name} on ${plural(run.total_images, 'image')}`}
          description={`Started ${dateTime(run.created_at)}${run.created_by ? ` by ${run.created_by}` : ''}.`}
          actions={
            <>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/projects/${projectId}/models/${run.model_id}`}>Open {run.model_name}</Link>
              </Button>
              {live && (
                <ConfirmAction
                  trigger={<><Square className="mr-1.5 h-3.5 w-3.5" aria-hidden />Cancel run</>}
                  disabled={!canEdit}
                  triggerTitle={canEdit ? undefined : 'Needs the editor role in this project'}
                  title={`Cancel ${name} on these images?`}
                  description={<p>Images already done keep their results; the rest are not run.</p>}
                  confirmLabel="Cancel run"
                  cancelLabel="Keep running"
                  pendingLabel="Cancelling…"
                  destructive
                  pending={cancel.isPending}
                  onConfirm={(done) => cancel.mutate(undefined, { onSuccess: done })}
                />
              )}
            </>
          }
        />
      </div>

      <section aria-label="Progress" className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <RunStatusMark status={run.status} className="text-base font-medium" />
          <span className="text-sm tabular-nums text-muted-foreground">
            {run.done_images} of {plural(run.total_images, 'image')}{took ? `, ${took}` : ''}
          </span>
        </div>
        <Progress value={run.total_images ? (run.done_images / run.total_images) * 100 : 0} className="h-2" />
        <div className="space-y-1 text-sm text-muted-foreground">
          {run.error && <p className={run.status === 'failed' ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'}>{run.error}</p>}
          <p>
            {run.status === 'pending' ? 'Will run on: ' : 'Ran on: '}
            <span className="text-foreground">{whereText(run)}</span>
          </p>
          {run.status === 'pending' && run.where.kind === 'agent' && (
            <p>An agent picks it up within a few seconds; with no agent online for 10 minutes, the platform's workers run it.</p>
          )}
          {run.status === 'pending' && (run.where.kind === 'cluster' || run.where.kind === 'cloud') && (
            <p>A container is starting there for this run (the first start pulls its image). If it hasn't started within 15 minutes, the platform's workers run it.</p>
          )}
          {run.result_summary.runner_failed && (
            <p>
              {run.result_summary.runner_failed.provider} couldn't run it ({run.result_summary.runner_failed.reason}), so
              the platform's workers took over.
            </p>
          )}
          {run.attempts > 1 && <p>Restarted {plural(run.attempts - 1, 'time')} after the executor stopped responding; images already done were kept.</p>}
          {run.runtime.ir_version_lowered_from && (
            <p>The model file declares ONNX IR {run.runtime.ir_version_lowered_from}, newer than this runtime reads; it ran with the IR version its operators need.</p>
          )}
        </div>
      </section>

      <Scores s={run.scores} at={at} />

      <section aria-labelledby="run-images" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="run-images" className="text-lg font-semibold">
            Images <span className="ml-1 text-sm font-normal text-muted-foreground">{total}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <Switch id="show-pred" checked={showPredictions} onCheckedChange={setShowPredictions} />
              <Label htmlFor="show-pred">Predictions</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="show-truth" checked={showTruth} onCheckedChange={setShowTruth} />
              <Label htmlFor="show-truth">Ground truth</Label>
            </div>
            <div className="flex w-64 items-center gap-3">
              <Label htmlFor="run-conf" className="shrink-0">Confidence</Label>
              <Slider
                id="run-conf"
                min={run.confidence_threshold}
                max={0.95}
                step={0.05}
                value={[sliderValue]}
                onValueChange={([v]) => setDraft(v)}
                onValueCommit={([v]) => { setDraft(null); setConfidence(v); }}
                aria-label="Lowest confidence kept"
              />
              <span className="w-10 text-right text-sm tabular-nums">{pct(sliderValue)}</span>
            </div>
          </div>
        </div>

        <ToggleGroup
          type="single"
          value={show}
          onValueChange={(v) => v && setShow(v as RunImageFilter)}
          className="flex-wrap justify-start"
          aria-label="Which images"
        >
          {FILTERS.filter((f) => scored || !f.needsTruth).map((f) => (
            <ToggleGroupItem key={f.value} value={f.value} size="sm" variant="outline">{f.label}</ToggleGroupItem>
          ))}
        </ToggleGroup>

        <BoxLegend scored={scored} />

        {images.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/3] w-full" />)}
          </div>
        ) : total === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            {show === 'all' ? 'No image left in this run.' : 'No image matches this filter.'}
          </p>
        ) : (
          <>
            <ul className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', images.isFetching && !live && 'opacity-70')}>
              {(images.data?.images ?? []).map((img) => (
                <ImageCard
                  key={img.project_image_id}
                  img={img}
                  showPredictions={showPredictions}
                  showTruth={showTruth}
                  onOpen={() => setOpenImage(img)}
                />
              ))}
            </ul>
            {total > PAGE && (
              <div className="flex items-center justify-end gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">
                  {offset + 1}–{Math.min(offset + PAGE, total)} of {total}
                </span>
                <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
                  <ChevronLeft className="h-4 w-4" aria-hidden /><span className="sr-only">Previous</span>
                </Button>
                <Button variant="outline" size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
                  <ChevronRight className="h-4 w-4" aria-hidden /><span className="sr-only">Next</span>
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <ImageDetail
        img={openImage}
        projectId={projectId!}
        showPredictions={showPredictions}
        showTruth={showTruth}
        onClose={() => setOpenImage(null)}
      />
    </div>
  );
}
