/** How the server is set up (GET /api/v1/system/info). */
export interface SystemInfo {
  /** The server's release (APP_VERSION); null in a local build */
  release: string | null;
  /** The address agents and devices are told to use */
  public_url: string;
  /** "setting": PUBLIC_URL is set. "browser"/"request": a guess from this page's address. */
  public_url_source: '' | 'setting' | 'browser' | 'request';
  compute_agent_image: string;
  edge_agent_image: string;
  /** The server has a hosted inference endpoint (INFERENCE_SERVICE_URL); otherwise models run on devices via Fleet. */
  hosted_inference?: boolean;
}
