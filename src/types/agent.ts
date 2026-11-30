// Agent Types
export type AgentStatus = 'ready' | 'busy' | 'offline' | 'error' | 'pending';

export interface GPUInfo {
  name: string;
  memory_total: number;
  memory_free: number;
  uuid: string;
  cuda_compute_capability?: string;
}

export interface SystemInfo {
  os: string;
  cpu_count: number;
  memory_total: number;
  python_version: string;
  cuda_version?: string;
  docker_version?: string;
}

/** The agent's release next to the hub's (the one its agents should run). */
export interface AgentVersionInfo {
  /** e.g. "v0.13.35"; null if the agent hasn't reported one */
  version?: string | null;
  /** This hub's release; null when the hub can't tell */
  latest_version?: string | null;
  update_available?: boolean;
  /** The image to pull when an update is available */
  update_image?: string | null;
}

export interface Agent extends AgentVersionInfo {
  agent_id: string;
  name: string;
  status: AgentStatus;
  is_online: boolean;
  gpu_count: number;
  gpu_info: GPUInfo[];
  system_info: SystemInfo;
  active_jobs: number;
  max_concurrent_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  last_heartbeat?: string;
  uptime_seconds?: number;
  created_at: string;
}

export interface AgentListItem extends AgentVersionInfo {
  agent_id: string;
  name: string;
  status: AgentStatus;
  is_online: boolean;
  gpu_count: number;
  gpu_info: GPUInfo[];
  system_info: SystemInfo;
  active_jobs: number;
  max_concurrent_jobs: number;
  last_heartbeat?: string;
  uptime_seconds?: number;
  completed_jobs: number;
  failed_jobs: number;
  created_at: string;
}

export interface RegisterAgentRequest {
  name: string;
  gpu_info: GPUInfo[];
  system_info: SystemInfo;
}

export interface RegisterAgentResponse {
  agent_id: string;
  name: string;
  api_key: string;
  secret_key: string;
  install_command: string;
  status: AgentStatus;
  /** The server address in the install command */
  api_url?: string;
  /** "setting": the server's PUBLIC_URL. "browser"/"request": a guess, worth checking. */
  api_url_source?: string;
}

export interface AgentJob {
  job_id: string;
  training_session_id?: string;
  model_version_id?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  framework?: string;
  task?: string;
  started_at?: string;
  completed_at?: string;
  error?: string;
}