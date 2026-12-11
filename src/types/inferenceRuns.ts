// Runs of a model version on images of its project (/api/v1/projects/{id}/inference-runs).

export type RunStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type RunImageFilter = 'all' | 'mistakes' | 'missed' | 'false' | 'failed' | 'no_truth';

export interface RunWhere {
  kind: 'agent' | 'platform' | 'cluster' | 'cloud' | 'other' | null;
  label: string;
}

export interface RunVersionRef {
  model_id: string;
  model_name: string;
  version_id: string;
  version_name: string;
  version_number: number;
  deployment_status: string;
}

export interface RunOptionVersion extends RunVersionRef {
  created_at: string;
  runnable: boolean;
  reason: string | null;
}

export interface RunOptionCompute {
  profile_id: string | null;
  name: string;
  is_default: boolean;
  available: boolean;
  where: RunWhere | null;
  note: string | null;
}

export interface RunOptions {
  versions: RunOptionVersion[];
  compute: RunOptionCompute[];
  default_confidence: number;
}

export interface RunStart {
  model_version_id: string;
  project_image_ids: number[];
  confidence_threshold: number;
  profile_id?: string | null;
}

export interface RunStarted {
  job_id: string;
  queued_images: number;
  skipped_images: number;
  where: RunWhere;
}

export interface RunRuntime {
  executor?: string;
  agent?: string;
  device?: string;
  providers?: string[];
  onnxruntime?: string;
  library?: string;
  library_version?: string;
  ir_version_lowered_from?: number;
}

export interface RunSummary extends RunVersionRef {
  job_id: string;
  purpose: string;
  status: RunStatus;
  total_images: number;
  done_images: number;
  confidence_threshold: number;
  where: RunWhere;
  runtime: RunRuntime;
  attempts: number;
  error: string | null;
  result_summary: {
    images?: number;
    predictions?: number;
    failed_images?: number;
    /** The cluster or RunPod couldn't run it, so the platform's workers did */
    runner_failed?: { provider: string; reason: string };
  };
  created_by: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface RunScores {
  images: number;
  ran: number;
  failed: number;
  with_truth: number;
  scored: number;
  boxes: number;
  boxes_by_class: Record<string, number>;
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  f1_score: number | null;
}

export interface RunDetail extends RunSummary {
  scored_at: number;
  scores: RunScores;
}

export interface RunPrediction {
  class_id?: number;
  class_name: string;
  confidence: number;
  /** Normalised [x1, y1, x2, y2]. */
  bbox: number[];
  /** Index of the ground-truth box it matched, or null (a false detection). */
  match: number | null;
  iou: number | null;
}

export interface RunTruth {
  class_name: string;
  bbox: number[];
  matched: boolean;
}

export interface RunImage {
  project_image_id: number;
  image_id: string;
  name: string;
  url: string | null;
  width: number | null;
  height: number | null;
  ran: boolean;
  error: string | null;
  has_truth: boolean;
  predictions: RunPrediction[];
  truth: RunTruth[];
  tp: number | null;
  fp: number | null;
  fn: number | null;
}

export interface RunImagesPage {
  total: number;
  scored_at: number;
  images: RunImage[];
}

export const isActiveRun = (status: RunStatus) => status === 'pending' || status === 'running';
