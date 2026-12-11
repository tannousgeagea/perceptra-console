// The servers that serve this model: Fleet devices that other applications call
// (their agent reports MALUMETRIX_SERVE_URL). Applications call them directly;
// the platform isn't on the request path.
import { Link } from 'react-router-dom';
import { Check, Copy, Server } from 'lucide-react';
import { Button } from '@/components/ui/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/ui/card';
import { Skeleton } from '@/components/ui/ui/skeleton';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { useModelDevices } from '@/hooks/useFleet';
import { cn } from '@/lib/utils';
import type { Device } from '@/types/fleet';
import type { ModelDetail } from '@/types/models';
import { DeviceStatusMark } from './FleetBits';
import { servingState, versionLabel } from './format';

function CopyButton({ text, label }: { text: string; label: string }) {
  const { copy, copied } = useCopyToClipboard();
  return (
    <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => copy(text, label)}
            aria-label={`Copy ${label.toLowerCase()}`}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

function ServerRow({ d, modelId, productionId }: { d: Device; modelId: string; productionId?: string }) {
  const s = d.serving!;
  const dm = d.models.find((m) => m.model_id === modelId);
  const runs = dm?.reported;
  const endpoint = `${s.url}/v1/infer/${modelId}`;
  const curl = [
    `curl -F file=@image.jpg \\`,
    ...(s.auth ? ['  -H "Authorization: Bearer $INFER_API_KEY" \\'] : []),
    `  "${endpoint}?confidence=0.25"`,
  ].join('\n');
  const state = servingState(d);
  const behind = runs && productionId && runs.version_id !== productionId;

  return (
    <li className="space-y-3 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <Link to={`/fleet/devices/${d.device_id}`} className="font-medium hover:underline">{d.name}</Link>
          <p className="text-xs text-muted-foreground">{[d.site?.name, ...d.labels].filter(Boolean).join(', ')}</p>
        </div>
        <DeviceStatusMark status={d.status} />
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Serves</dt>
        <dd className={cn(behind && 'text-amber-700 dark:text-amber-400')}>
          {runs ? versionLabel(runs) : 'Nothing of this model yet'}
          {behind && ', not the production version'}
          {dm?.desired && runs && dm.desired.version_id !== runs.version_id && `, updating to ${versionLabel(dm.desired)}`}
        </dd>
        <dt className="text-muted-foreground">Service</dt>
        <dd className={cn('break-words', state.bad && 'text-rose-600 dark:text-rose-400')}>{state.text}</dd>
        <dt className="text-muted-foreground">API key</dt>
        <dd>{s.auth === true ? 'Required (INFER_API_KEY on the server)' : s.auth === false ? 'Not required' : 'Unknown'}</dd>
      </dl>
      <div className="flex items-center gap-1 rounded-md bg-muted px-3 py-1.5">
        <code className="min-w-0 flex-1 truncate text-xs">{endpoint}</code>
        <CopyButton text={endpoint} label="Endpoint" />
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Example request</summary>
        <div className="relative mt-2">
          <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2.5 pr-11 text-xs leading-relaxed"><code>{curl}</code></pre>
          <div className="absolute right-1 top-1"><CopyButton text={curl} label="Example request" /></div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Send an image (multipart <code>file</code>, or the raw bytes); the answer lists the detections with
          normalised boxes. <code>GET {s.url}/v1/models</code> says which version it serves.
        </p>
      </details>
    </li>
  );
}

export function ServingEndpoints({ model }: { model: ModelDetail }) {
  const { data: devices = [], isLoading } = useModelDevices(model.id);
  const servers = devices.filter((d) => d.serving);
  const production = model.versions.find((v) => v.deployment_status === 'production');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Server className="h-4 w-4 text-muted-foreground" aria-hidden />Serving endpoints</CardTitle>
        <CardDescription>
          Servers that run this model for other applications. Applications call them directly; send a version to them
          with Deploy to devices.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : servers.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-6 text-sm text-muted-foreground">
            No server runs this model. A server is a Fleet device that other applications call, on your premises or
            in the cloud: when you add a device, fill in <span className="text-foreground">Address applications will
            call</span>, then deploy this model to it.
          </p>
        ) : (
          <ul className="divide-y rounded-md border">
            {servers.map((d) => (
              <ServerRow key={d.device_id} d={d} modelId={model.id} productionId={production?.id} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
