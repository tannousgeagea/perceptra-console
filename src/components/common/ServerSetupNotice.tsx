// Where agents and devices are set up: says what the server is missing for
// their install commands to work elsewhere (its public address, its release).
import { Info } from 'lucide-react';
import { useSystemInfo } from '@/hooks/useSystemInfo';
import { cn } from '@/lib/utils';

export function ServerSetupNotice({ className }: { className?: string }) {
  const { data } = useSystemInfo();
  if (!data) return null;

  const guessedUrl = data.public_url_source !== 'setting';
  const noRelease = !data.release;
  if (!guessedUrl && !noRelease) return null;

  return (
    <div className={cn('flex gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm', className)}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <div className="space-y-1.5">
        <p className="font-medium">This server isn't fully set up for machines elsewhere</p>
        {guessedUrl && (
          <p className="text-muted-foreground">
            It has no public address, so install commands use the one you opened Malumetrix with
            {data.public_url && <> (<code className="font-mono text-xs">{data.public_url}</code>)</>}.
            A machine that reaches the server another way needs that changed. To fix it for everyone, set{' '}
            <code className="font-mono text-xs">PUBLIC_URL</code> on the server.
          </p>
        )}
        {noRelease && (
          <p className="text-muted-foreground">
            It doesn't know its release, so new agents get the <code className="font-mono text-xs">latest</code>{' '}
            image and agent cards can't say when an update is due. Images published by CI know it; for a local
            build, set <code className="font-mono text-xs">APP_VERSION</code> (e.g. v0.13.36).
          </p>
        )}
      </div>
    </div>
  );
}
