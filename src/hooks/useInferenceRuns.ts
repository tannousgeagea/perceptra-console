// hooks/useInferenceRuns.ts — running a model version on chosen images, and its results.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiFetch, withQuery } from '@/services/apiClient';
import {
  isActiveRun,
  type RunDetail,
  type RunImageFilter,
  type RunImagesPage,
  type RunOptions,
  type RunStart,
  type RunStarted,
  type RunSummary,
} from '@/types/inferenceRuns';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // FastAPI validation errors come as a list.
    const detail = Array.isArray(body.detail) ? body.detail[0]?.msg : body.detail;
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${res.status})`);
  }
  return res.json();
}

const base = (projectId: string) => `/api/v1/projects/${projectId}/inference-runs`;
const POLL = 2_000;

/** The versions that can run and where a run would go; loaded when the dialog opens. */
export const useRunOptions = (projectId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: ['inference-runs', projectId, 'options'],
    queryFn: () => call<RunOptions>(`${base(projectId!)}/options`),
    enabled: !!projectId && enabled,
    staleTime: 15_000,
  });

export const useStartRun = (projectId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RunStart) =>
      call<RunStarted>(base(projectId!), { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inference-runs', projectId] }),
  });
};

/** Recent runs of the project (newest first); refreshes while one is still going. */
export const useInferenceRuns = (projectId: string | undefined, modelId?: string) =>
  useQuery({
    queryKey: ['inference-runs', projectId, 'list', modelId ?? null],
    queryFn: () => call<{ total: number; runs: RunSummary[] }>(
      withQuery(base(projectId!), { limit: 50, model_id: modelId })),
    enabled: !!projectId,
    refetchInterval: (q) => (q.state.data?.runs.some((r) => isActiveRun(r.status)) ? 5_000 : false),
  });

/** One run, scored at `confidence`; polls while it runs. */
export const useInferenceRun = (projectId: string | undefined, jobId: string | undefined, confidence?: number) =>
  useQuery({
    queryKey: ['inference-runs', projectId, 'run', jobId, confidence ?? null],
    queryFn: () => call<RunDetail>(withQuery(`${base(projectId!)}/${jobId}`, { confidence })),
    enabled: !!projectId && !!jobId,
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data && isActiveRun(q.state.data.status) ? POLL : false),
  });

export interface RunImagesQuery {
  show: RunImageFilter;
  confidence?: number;
  limit: number;
  offset: number;
}

/** A page of the run's images with their boxes; `live` keeps it refreshing while the run goes. */
export const useRunImages = (projectId: string | undefined, jobId: string | undefined, query: RunImagesQuery, live: boolean) =>
  useQuery({
    queryKey: ['inference-runs', projectId, 'images', jobId, query],
    queryFn: () => call<RunImagesPage>(withQuery(`${base(projectId!)}/${jobId}/images`, { ...query })),
    enabled: !!projectId && !!jobId,
    placeholderData: keepPreviousData,
    refetchInterval: live ? POLL * 2 : false,
  });

export const useCancelRun = (projectId: string | undefined, jobId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call<{ status: string }>(`${base(projectId!)}/${jobId}/cancel`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inference-runs', projectId] }),
    onError: (err: Error) => toast.error(err.message),
  });
};
