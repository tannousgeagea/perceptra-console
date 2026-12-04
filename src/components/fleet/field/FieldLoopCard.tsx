// How close the model is to learning from its field frames: the next retrain
// ("every N reviewed field frames" policy) and the field test set new versions
// are compared with production on.
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/ui/card';
import { Button } from '@/components/ui/ui/button';
import { Progress } from '@/components/ui/ui/progress';
import { useCreateRetrainingPolicy } from '@/hooks/useModelDeploy';
import type { ModelField } from '@/types/fleet';
import { plural } from '../format';

const DEFAULT_EVERY = 50;

function Meter({ label, value, max, children }: { label: string; value: number; max: number; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm tabular-nums text-muted-foreground">{value} / {max}</p>
      </div>
      <Progress value={Math.min(100, (value / Math.max(1, max)) * 100)} className="h-2"
                aria-label={`${label}: ${value} of ${max}`} />
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function at(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

export function FieldLoopCard({ field, modelId, canEdit }: { field: ModelField; modelId: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const create = useCreateRetrainingPolicy(modelId);
  const { training_frames: frames, field_test: test, policy } = field;
  const since = frames.since_version ? `not in ${frames.since_version}'s dataset yet` : 'not trained on yet';

  let next: ReactNode;
  if (!policy) {
    next = `${plural(frames.new, 'reviewed field frame')} ${since}. Nothing retrains on them automatically.`;
  } else if (!policy.is_active) {
    next = `${plural(frames.new, 'reviewed field frame')} ${since}. The policy is paused (Retraining tab).`;
  } else if (frames.training_now) {
    next = `${frames.since_version} is training on the earlier frames; these count toward the run after it.`;
  } else if (frames.new >= policy.every && policy.cooldown_until) {
    next = `Enough frames. The next run starts after the cooldown, ${at(policy.cooldown_until)}.`;
  } else if (frames.new >= policy.every) {
    next = policy.auto_submit_training
      ? 'Enough frames. Training starts at the next hourly check.'
      : 'Enough frames. The next hourly check prepares a new version for you to start.';
  } else {
    next = `${plural(policy.every - frames.new, 'more reviewed frame')} until the next retrain.`;
  }

  const testReady = test.reviewed >= test.min_images;
  const waiting = test.held_out - test.reviewed;

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <CardTitle>Learning from the field</CardTitle>
        <CardDescription>
          4 in 5 reviewed field frames go into training; the other 1 in 5 is held out as the field test set, so a new
          version is only promoted automatically when it beats production on your own cameras too.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <Meter label="Next retrain" value={frames.new} max={policy?.every ?? DEFAULT_EVERY}>{next}</Meter>
          {!policy && (
            <Button
              size="sm"
              variant="outline"
              disabled={!canEdit || create.isPending}
              title={canEdit ? undefined : 'Needs the editor role in this project'}
              onClick={() => create.mutate(
                { trigger_type: 'field_frames', min_new_field_frames: DEFAULT_EVERY, auto_create_dataset_version: true, auto_submit_training: true },
                { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fleet', 'field'] }) },
              )}
            >
              {create.isPending ? 'Adding…' : `Retrain every ${DEFAULT_EVERY} reviewed frames`}
            </Button>
          )}
        </div>
        <Meter label="Field test set" value={test.reviewed} max={test.min_images}>
          {testReady
            ? `${plural(test.reviewed, 'reviewed frame')}: new versions are compared with production on them.`
            : `${plural(test.min_images - test.reviewed, 'more reviewed frame')} needed before it counts; until then validation decides.`}
          {waiting > 0 && ` ${plural(waiting, 'held-out frame')} waiting for review (marked Field test below).`}
        </Meter>
      </CardContent>
    </Card>
  );
}
