// /projects/:projectId/inference — the project's model runs, newest first.
// A run is started from the Dataset page: select images, then "Run model".
import { Link, useParams } from 'react-router-dom';
import { Images } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ago, plural } from '@/components/fleet/format';
import { RunStatusMark } from '@/components/inference/RunBits';
import { pct, whereText } from '@/components/inference/runFormat';
import { Button } from '@/components/ui/ui/button';
import { Skeleton } from '@/components/ui/ui/skeleton';
import { useInferenceRuns } from '@/hooks/useInferenceRuns';
import { cn } from '@/lib/utils';

const GRID = 'md:grid-cols-[minmax(0,1.4fr)_9rem_minmax(0,1fr)_minmax(0,1.2fr)_8rem]';

export default function InferenceRuns() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data, isLoading, error } = useInferenceRuns(projectId);
  const runs = data?.runs ?? [];

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Model runs"
        description="A version run on images you chose, to see what it predicts next to their ground truth."
        actions={
          <Button size="sm" asChild>
            <Link to={`/projects/${projectId}/dataset`}><Images className="mr-1.5 h-4 w-4" aria-hidden />Choose images</Link>
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      ) : error ? (
        <p className="text-sm text-destructive">{error instanceof Error ? error.message : 'Could not load the runs'}.</p>
      ) : runs.length === 0 ? (
        <div className="space-y-3 rounded-lg border border-dashed px-6 py-12 text-center">
          <p className="font-medium">No run yet</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            On the Dataset page, select images, then choose Run model. Pick a version and where it runs; the results
            open here.
          </p>
          <Button size="sm" variant="outline" asChild>
            <Link to={`/projects/${projectId}/dataset`}>Go to the dataset</Link>
          </Button>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border">
          <li className={cn('hidden gap-6 px-4 py-2 text-xs font-medium text-muted-foreground md:grid', GRID)} aria-hidden>
            <span>Version</span><span>Images</span><span>Status</span><span>Ran on</span><span>Started</span>
          </li>
          {runs.map((r) => {
            const found = r.result_summary.predictions;
            return (
              <li key={r.job_id}>
                <Link
                  to={`/projects/${projectId}/inference/${r.job_id}`}
                  className={cn('grid gap-1 px-4 py-3 text-sm transition-colors hover:bg-muted/50 md:items-center md:gap-6', GRID)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.model_name} {r.version_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      Boxes at {pct(r.confidence_threshold)} or more{found != null ? `, ${plural(found, 'box', 'boxes')} found` : ''}
                    </span>
                  </span>
                  <span className="tabular-nums">{r.done_images} of {r.total_images}</span>
                  <RunStatusMark status={r.status} />
                  <span className="min-w-0 truncate text-muted-foreground">{whereText(r)}</span>
                  <span className="text-muted-foreground" title={r.created_by ?? undefined}>{ago(r.created_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
