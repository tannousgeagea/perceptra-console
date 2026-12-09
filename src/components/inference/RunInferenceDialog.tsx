// Run a model version on chosen images of the project, then open the run's page.
// The run happens on the organization's compute (an agent, or the platform's workers);
// nothing is written to the images.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/ui/dialog';
import { Label } from '@/components/ui/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/ui/select';
import { Slider } from '@/components/ui/ui/slider';
import { Skeleton } from '@/components/ui/ui/skeleton';
import { useRunOptions, useStartRun } from '@/hooks/useInferenceRuns';
import { plural } from '@/components/fleet/format';
import type { RunOptionVersion } from '@/types/inferenceRuns';

interface RunInferenceDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Project image ids to run on. */
  projectImageIds: number[];
}

const DEFAULT_PROFILE = '__default__';

/** The production version of the first model that has one, else the newest that can run. */
function pickVersion(versions: RunOptionVersion[]): string {
  const runnable = versions.filter((v) => v.runnable);
  return (runnable.find((v) => v.deployment_status === 'production') ?? runnable[0])?.version_id ?? '';
}

const versionText = (v: RunOptionVersion) =>
  `${v.version_name}${v.deployment_status === 'production' ? ' (production)' : v.deployment_status === 'staging' ? ' (staging)' : ''}`;

export function RunInferenceDialog({ projectId, open, onOpenChange, projectImageIds }: RunInferenceDialogProps) {
  const navigate = useNavigate();
  const { data: options, isLoading, error } = useRunOptions(projectId, open);
  const start = useStartRun(projectId);
  const [versionId, setVersionId] = useState('');
  const [profileId, setProfileId] = useState(DEFAULT_PROFILE);
  const [confidence, setConfidence] = useState(0.25);

  // Defaults once the options arrive (and again each time the dialog opens)
  useEffect(() => {
    if (!open || !options) return;
    setVersionId((current) => current && options.versions.some((v) => v.version_id === current && v.runnable)
      ? current : pickVersion(options.versions));
    const preferred = options.compute.find((c) => c.is_default && c.available) ?? options.compute.find((c) => c.available);
    setProfileId(preferred?.profile_id ?? DEFAULT_PROFILE);
    setConfidence(options.default_confidence);
  }, [open, options]);

  useEffect(() => {
    if (!open) start.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const models = useMemo(() => {
    const byModel = new Map<string, { name: string; versions: RunOptionVersion[] }>();
    for (const v of options?.versions ?? []) {
      const entry = byModel.get(v.model_id) ?? { name: v.model_name, versions: [] };
      entry.versions.push(v);
      byModel.set(v.model_id, entry);
    }
    return [...byModel.entries()];
  }, [options]);

  const compute = options?.compute ?? [];
  const chosenCompute = compute.find((c) => (c.profile_id ?? DEFAULT_PROFILE) === profileId);
  const chosenVersion = options?.versions.find((v) => v.version_id === versionId);
  const count = projectImageIds.length;
  const canStart = !!chosenVersion?.runnable && !!chosenCompute?.available && count > 0 && !start.isPending;

  const submit = () => {
    if (!chosenVersion) return;
    start.mutate(
      {
        model_version_id: chosenVersion.version_id,
        project_image_ids: projectImageIds,
        confidence_threshold: confidence,
        profile_id: profileId === DEFAULT_PROFILE ? null : profileId,
      },
      {
        onSuccess: (run) => {
          onOpenChange(false);
          navigate(`/projects/${projectId}/inference/${run.job_id}`);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Run a model on {plural(count, 'image')}</DialogTitle>
          <DialogDescription>
            See what a version predicts on these images, next to their ground truth. Nothing is saved to the images.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : error ? (
          <p className="text-sm text-destructive">{error instanceof Error ? error.message : 'Could not load the models'}.</p>
        ) : models.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            No trained version in this project yet. Train a model first; its versions can then run here.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="run-version">Version</Label>
              <Select value={versionId} onValueChange={setVersionId}>
                <SelectTrigger id="run-version"><SelectValue placeholder="Choose a version" /></SelectTrigger>
                <SelectContent>
                  {models.map(([modelId, m]) => (
                    <SelectGroup key={modelId}>
                      <SelectLabel>{m.name}</SelectLabel>
                      {m.versions.map((v) => (
                        <SelectItem key={v.version_id} value={v.version_id} disabled={!v.runnable}>
                          {m.name} {versionText(v)}{v.runnable ? '' : ` — ${v.reason}`}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {!options?.versions.some((v) => v.runnable) && (
                <p className="text-xs text-muted-foreground">
                  None of the versions has an ONNX file; it's exported at the end of training.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="run-where">Where it runs</Label>
              {compute.length > 1 ? (
                <Select value={profileId} onValueChange={setProfileId}>
                  <SelectTrigger id="run-where"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {compute.map((c) => (
                      <SelectItem key={c.profile_id ?? DEFAULT_PROFILE} value={c.profile_id ?? DEFAULT_PROFILE} disabled={!c.available}>
                        {c.name}{c.where ? ` — ${c.where.label}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p id="run-where" className="text-sm">{chosenCompute?.where?.label ?? 'No compute available'}</p>
              )}
              {chosenCompute?.note && (
                <p className={chosenCompute.available ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>
                  {chosenCompute.note}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor="run-confidence">Lowest confidence kept</Label>
                <span className="text-sm tabular-nums">{Math.round(confidence * 100)}%</span>
              </div>
              <Slider
                id="run-confidence"
                min={0.05}
                max={0.95}
                step={0.05}
                value={[confidence]}
                onValueChange={([value]) => setConfidence(value)}
                aria-label="Lowest confidence kept"
              />
              <p className="text-xs text-muted-foreground">
                You can raise it on the results page without running again; lowering it needs a new run.
              </p>
            </div>

            {start.error && <p className="text-sm text-destructive">{start.error.message}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!canStart}>
            {start.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />Starting…</> : `Run on ${plural(count, 'image')}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
