// The one-time code and the commands that use it. Shown once: right after a
// device is added, or after asking for a new code.
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/ui/button';
import { Checkbox } from '@/components/ui/ui/checkbox';
import { Input } from '@/components/ui/ui/input';
import { Label } from '@/components/ui/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/ui/tabs';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import type { Enrollment } from '@/types/fleet';
import { dateTime, platformUrl } from './format';

function Snippet({ text, label }: { text: string; label: string }) {
  const { copy, copied } = useCopyToClipboard();
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2.5 pr-11 text-xs leading-relaxed"><code>{text}</code></pre>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-1 top-1 h-7 w-7"
        onClick={() => copy(text, label)}
        aria-label={`Copy ${label.toLowerCase()}`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

/** A key for the inference service, made in the browser: it only ever exists in the file shown. */
function newApiKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const isHttpUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);

export function EnrollmentCode({ enrollment, deviceName }: { enrollment: Enrollment; deviceName: string }) {
  const { copy, copied } = useCopyToClipboard();
  const [gpu, setGpu] = useState(false);
  // A server: other applications call its inference service at this address
  const [serveUrl, setServeUrl] = useState('');
  const [withKey, setWithKey] = useState(true);
  const [apiKey] = useState(newApiKey);
  const serve = isHttpUrl(serveUrl.trim()) ? serveUrl.trim().replace(/\/+$/, '') : '';
  // Publish the service on the port the address names, so applications reach it there
  const hostPort = (serve && serve.match(/^https?:\/\/[^/:]+:(\d{1,5})(?:\/|$)/i)?.[1]) || '8080';
  const url = enrollment.platform_url || platformUrl();
  const pip = [
    'pip install ./edge-agent',
    `malumetrix-edge --url ${url} enroll --code ${enrollment.code}`,
    `malumetrix-edge --url ${url} run`,
  ].join('\n');
  const docker = [
    'docker run -d --name malumetrix-edge --restart unless-stopped \\',
    '  -v malumetrix-data:/var/lib/malumetrix \\',
    `  -e MALUMETRIX_URL=${url} \\`,
    `  -e MALUMETRIX_ENROLL_CODE=${enrollment.code} \\`,
    `  ${enrollment.agent_image ?? 'malumetrix-edge-agent'}`,
  ].join('\n');
  // The agent plus Malumetrix's inference service, one file (edge-inference/docker-compose.yml)
  const inferenceImage = gpu ? enrollment.inference_gpu_image : enrollment.inference_image;
  const compose = [
    'services:',
    '  edge-agent:',
    `    image: ${enrollment.agent_image ?? 'malumetrix-edge-agent'}`,
    '    restart: unless-stopped',
    '    volumes: [malumetrix-data:/var/lib/malumetrix]',
    '    environment:',
    `      MALUMETRIX_URL: ${url}`,
    `      MALUMETRIX_ENROLL_CODE: ${enrollment.code}`,
    '      MALUMETRIX_ACCEPTS: onnx',
    '      MALUMETRIX_NOTIFY_URL: http://inference:8080/v1/reload',
    '      MALUMETRIX_HEALTH_TIMEOUT: "120"',
    '      MALUMETRIX_LOCAL_API: 0.0.0.0:7070',
    // Reported to the platform, which lists the device as a server of its models
    ...(serve ? [`      MALUMETRIX_SERVE_URL: ${serve}`] : []),
    '  inference:',
    `    image: ${inferenceImage ?? 'malumetrix-edge-inference'}`,
    '    restart: unless-stopped',
    ...(gpu ? [
      '    deploy:',
      '      resources:',
      '        reservations:',
      '          devices: [{driver: nvidia, count: all, capabilities: [gpu]}]',
    ] : []),
    '    depends_on: [edge-agent]',
    '    volumes: [malumetrix-data:/var/lib/malumetrix:ro]',
    '    environment:',
    '      MALUMETRIX_AGENT_URL: http://edge-agent:7070',
    ...(serve && withKey ? [`      INFER_API_KEY: ${apiKey}`] : []),
    `    ports: ["${hostPort}:8080"]`,
    'volumes:',
    '  malumetrix-data:',
  ].join('\n');
  const sdk = [
    'from malumetrix_edge import EdgeClient',
    '',
    `edge = EdgeClient(url="${url}", code="${enrollment.code}",`,
    '                  on_model_update=load)   # your function: load the file, return True if it works',
    'edge.start()',
  ].join('\n');

  return (
    <div className="space-y-5">
      <div className="rounded-lg border bg-muted/40 p-4">
        <p className="text-sm text-muted-foreground">One-time code for {deviceName}</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <span className="select-all font-mono text-2xl font-semibold tracking-[0.15em]">{enrollment.code}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => copy(enrollment.code, 'Code')}>
            {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
            Copy code
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Works once, until {dateTime(enrollment.expires_at)}. It won't be shown again; you can ask for a new one on the device's page.
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Start the agent on the device</h3>
        <Tabs defaultValue="compose">
          <TabsList>
            <TabsTrigger value="compose">Agent + inference</TabsTrigger>
            <TabsTrigger value="docker">Agent only</TabsTrigger>
            <TabsTrigger value="pip">Python</TabsTrigger>
            <TabsTrigger value="sdk">Inside your app</TabsTrigger>
          </TabsList>
          <TabsContent value="compose" className="space-y-2">
            <div className="flex items-center gap-1" role="group" aria-label="Where the model runs">
              <Button type="button" size="sm" variant={gpu ? 'ghost' : 'secondary'} aria-pressed={!gpu} onClick={() => setGpu(false)}>
                CPU
              </Button>
              <Button type="button" size="sm" variant={gpu ? 'secondary' : 'ghost'} aria-pressed={gpu} onClick={() => setGpu(true)}>
                NVIDIA GPU
              </Button>
            </div>
            <div className="space-y-2 rounded-md border p-3">
              <Label htmlFor="serve-url">Address applications will call (optional)</Label>
              <Input
                id="serve-url"
                value={serveUrl}
                onChange={(e) => setServeUrl(e.target.value)}
                placeholder="http://10.0.4.12:8080"
                inputMode="url"
                autoComplete="off"
              />
              {serveUrl.trim() && !serve && (
                <p className="text-xs text-destructive">Start with http:// or https://, e.g. http://10.0.4.12:8080.</p>
              )}
              <p className="text-xs text-muted-foreground">
                For a server that other applications call. The device reports it, and each model's Deployment tab lists
                it with its version and health. Leave empty for a device that only runs its own cameras.
              </p>
              {serve && (
                <div className="flex items-start gap-2 pt-1">
                  <Checkbox id="serve-key" checked={withKey} onCheckedChange={(v) => setWithKey(v === true)} className="mt-0.5" />
                  <Label htmlFor="serve-key" className="text-sm font-normal leading-snug">
                    Ask applications for an API key. A new key is in the file below (<code>INFER_API_KEY</code>) and
                    nowhere else: keep a copy for the applications, which send <code>Authorization: Bearer &lt;key&gt;</code>.
                  </Label>
                </div>
              )}
            </div>
            <Snippet text={compose} label="Compose file" />
            <p className="text-xs text-muted-foreground">
              Save it as <code>docker-compose.yml</code> on the device and run <code>docker compose up -d</code>.
              Deployed object detection models are then served at{' '}
              <code>{serve || 'http://<device>:8080'}/v1/infer/&lt;model_id&gt;</code>; send an image, get the detections.
              A version that fails to load is rolled back automatically.
              {gpu && ' The GPU image needs the NVIDIA Container Toolkit on the device.'}
            </p>
          </TabsContent>
          <TabsContent value="docker" className="space-y-2">
            <Snippet text={docker} label="Docker command" />
            <p className="text-xs text-muted-foreground">
              {enrollment.agent_image
                ? 'Docker pulls the agent image, the same release as this platform. '
                : <>Build the image from <code>edge-agent/</code> first. </>}
              Your inference container mounts the same volume and loads{' '}
              <code>models/&lt;model_id&gt;/current/</code>.
            </p>
          </TabsContent>
          <TabsContent value="pip" className="space-y-2">
            <Snippet text={pip} label="Commands" />
            <p className="text-xs text-muted-foreground">Python 3.8 or newer, nothing else to install. Run it as a service so it restarts with the device.</p>
          </TabsContent>
          <TabsContent value="sdk" className="space-y-2">
            <Snippet text={sdk} label="Python code" />
            <p className="text-xs text-muted-foreground">If your inference runs in Python, the agent can live inside it; returning False rolls the version back.</p>
          </TabsContent>
        </Tabs>
        <p className="text-xs text-muted-foreground">
          The agent only makes outgoing calls to {url}; it needs no open port (a server opens its inference port, 8080,
          to the applications that call it). The agent's README covers reload hooks, health checks and the local API.
        </p>
      </div>
    </div>
  );
}
