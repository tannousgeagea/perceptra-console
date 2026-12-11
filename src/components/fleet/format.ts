// Words and numbers for the fleet screens. Pure functions.
import { baseURL } from '@/components/api/base';
import type {
  Device,
  DeviceModel,
  DeviceStatus,
  FleetVersionRef,
  ReportedStatus,
  Rollout,
  RolloutProgress,
  RolloutStatus,
  TargetState,
} from '@/types/fleet';

export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  online: 'Online',
  stale: 'Missed heartbeats',
  offline: 'Offline',
  pending: 'Waiting to enroll',
  revoked: 'Revoked',
};

export const DEVICE_STATUS_HINT: Record<DeviceStatus, string> = {
  online: 'Checked in within its last three heartbeats',
  stale: 'No heartbeat for a few minutes',
  offline: 'No heartbeat for over 10 minutes',
  pending: 'Added, but the agent has not used its code yet',
  revoked: 'Its key no longer works; models it had keep running',
};

export const REPORTED_LABEL: Record<ReportedStatus, string> = {
  pending: 'Not installed yet',
  downloading: 'Downloading',
  running: 'Running',
  failed: 'Failed',
  rolled_back: 'Went back',
};

export const ROLLOUT_LABEL: Record<RolloutStatus, string> = {
  preparing: 'Preparing files',
  canary: 'Canary',
  rolling: 'Rolling out',
  paused: 'Paused',
  completed: 'Completed',
  superseded: 'Replaced by a newer rollout',
  failed: 'Failed',
};

export const TARGET_LABEL: Record<TargetState, string> = {
  waiting: 'Waiting',
  assigned: 'Updating',
  updated: 'Updated',
  failed: 'Failed',
  skipped: 'Skipped',
};

/** "line-2, jetson ,line-2" → ["line-2", "jetson"]. */
export const parseLabels = (text: string) =>
  [...new Set(text.split(',').map((l) => l.trim()).filter(Boolean))];

/** The address devices use to reach the platform (the API, not this page, when they differ). */
export const platformUrl = () =>
  (/^https?:\/\//.test(baseURL) ? baseURL.replace(/\/$/, '') : window.location.origin);

export const versionLabel =(v: FleetVersionRef | null | undefined) =>
  v ? v.version_name || `v${v.version_number}` : '—';

export const plural = (count: number, word: string, many = `${word}s`) =>
  `${count.toLocaleString()} ${count === 1 ? word : many}`;

/** "3 of 5 updated, 1 failed". */
export function progressSentence(p: RolloutProgress): string {
  const parts = [`${p.updated} of ${p.total} updated`];
  if (p.failed) parts.push(`${p.failed} failed`);
  if (p.offline) parts.push(`${p.offline} offline`);
  return parts.join(', ');
}

/** What a device-model pair is doing, in a few words. */
export function deviceModelSentence(dm: DeviceModel): string {
  const running = versionLabel(dm.reported);
  if (dm.in_sync && dm.reported_status === 'rolled_back') return `${running} running, went back after a newer version failed`;
  if (dm.in_sync) return dm.reported ? `${running} running` : 'Nothing installed';
  if (dm.reported_status === 'downloading') return `${running === '—' ? 'Installing' : `${running}, getting`} ${versionLabel(dm.desired)}`;
  if (dm.reported_status === 'failed') return `${versionLabel(dm.desired)} failed`;
  return dm.reported ? `${running}, should run ${versionLabel(dm.desired)}` : `Should run ${versionLabel(dm.desired)}`;
}

/**
 * Where a rollback of this rollout sends each device, grouped by version (the server's rule):
 * every reached device back to the version it ran when asked, unless it ran nothing before,
 * was already on this rollout's version, or is revoked.
 */
export function rollbackGroups(r: Rollout): { version: FleetVersionRef; devices: string[] }[] {
  const groups = new Map<string, { version: FleetVersionRef; devices: string[] }>();
  for (const t of r.targets ?? []) {
    if (!['assigned', 'updated', 'failed'].includes(t.state) || t.device_status === 'revoked') continue;
    if (!t.from_version || t.from_version.version_id === t.version?.version_id) continue;
    const g = groups.get(t.from_version.version_id) ?? { version: t.from_version, devices: [] };
    g.devices.push(t.device_name);
    groups.set(t.from_version.version_id, g);
  }
  return [...groups.values()].sort((a, b) => b.devices.length - a.devices.length);
}

/** "v3" or "v2 and v3": the versions a rollout replaced, from what each device ran when asked. */
export function replacedVersions(r: Rollout): string {
  const names = [...new Set((r.targets ?? []).map((t) => t.from_version && versionLabel(t.from_version)).filter(Boolean))] as string[];
  if (names.length === 0) return r.previous_version ? versionLabel(r.previous_version) : '';
  return listNames(names);
}

/** "a, b and c". */
export const listNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The canary's countdown: minutes left before the rest of the fleet follows, or null. */
export function canaryMinutesLeft(r: Rollout, now = Date.now()): number | null {
  if (r.status !== 'canary' || !r.canary_healthy_since) return null;
  const done = new Date(r.canary_healthy_since).getTime() + r.canary_minutes * 60_000;
  return Math.max(0, Math.ceil((done - now) / 60_000));
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** How a server's inference service answered the agent's last check, in words. */
export function servingState(d: Pick<Device, 'status' | 'serving'>): { text: string; bad: boolean } {
  const s = d.serving;
  if (!s) return { text: 'Not a server', bad: false };
  if (d.status !== 'online') return { text: 'Not checked lately: the device is not online', bad: true };
  if (s.healthy === null) return { text: s.error ?? 'Not checked yet', bad: !!s.error };
  if (!s.healthy) return { text: s.error ? `Not answering: ${s.error}` : 'Not answering', bad: true };
  return { text: `Answering${s.checked_at ? `, checked ${ago(s.checked_at)}` : ''}`, bad: false };
}

export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

/** The health numbers people look for, in the order they look for them. */
export const HEALTH_METRICS: { key: string; label: string; unit: string; digits: number; max?: number }[] = [
  { key: 'fps', label: 'Frames per second', unit: 'fps', digits: 1 },
  { key: 'latency_ms', label: 'Latency', unit: 'ms', digits: 0 },
  { key: 'errors', label: 'Errors', unit: '', digits: 0 },
  { key: 'cpu_percent', label: 'CPU', unit: '%', digits: 0, max: 100 },
  { key: 'gpu_percent', label: 'GPU', unit: '%', digits: 0, max: 100 },
  { key: 'memory_percent', label: 'Memory', unit: '%', digits: 0, max: 100 },
  { key: 'temperature_c', label: 'Temperature', unit: '°C', digits: 0 },
  { key: 'disk_free_gb', label: 'Free disk', unit: 'GB', digits: 1 },
];

export function metricValue(value: unknown, digits: number, unit: string): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const text = value.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  return unit === '%' ? `${text}%` : unit ? `${text} ${unit}` : text;
}
