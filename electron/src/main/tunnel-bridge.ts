import http, {
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import {
  REMOTE_TUNNEL_STREAM_KIND,
  matchTunnelRoute,
  type RemoteTunnelRouteRule,
} from '@nimiplatform/kit/shell/electron/main';

export type ManifestTunnelRouteEntry = Readonly<{
  path: string;
  methods?: readonly string[];
  kind: 'http' | 'websocket';
}>;

/**
 * Canonical pc-app-tunnel route allowlist for VoiceStudio.
 * Must stay 1:1 with `remote_access.routes` in `nimi.app.yaml`.
 * Browser fetch and WebSocket requests use the `/api` transport prefix, which
 * this forwarder strips before proxying to BackendSupervisor on localhost.
 * Strictly excludes `/api/system/*`, `/api/admin/*`, `/api/v1/*`, `/api/mcp*`,
 * `/api/internal*`, `/api/debug*`, and arbitrary wildcards.
 */
export const VOICESTUDIO_MANIFEST_TUNNEL_ROUTES: readonly ManifestTunnelRouteEntry[] = Object.freeze([
  { path: '/api/health', methods: ['GET'], kind: 'http' },
  { path: '/api/engines', methods: ['GET'], kind: 'http' },
  { path: '/api/generate', methods: ['POST'], kind: 'http' },
  { path: '/api/generate/recover', methods: ['POST'], kind: 'http' },
  { path: '/api/audio/:filename', methods: ['GET'], kind: 'http' },
  { path: '/api/audio/:dir/:filename', methods: ['GET'], kind: 'http' },
  { path: '/api/watermark/status', methods: ['GET'], kind: 'http' },
  { path: '/api/watermark/settings', methods: ['POST'], kind: 'http' },
  { path: '/api/projects', methods: ['GET', 'POST'], kind: 'http' },
  { path: '/api/projects/:project_id', methods: ['GET', 'PUT', 'PATCH', 'DELETE'], kind: 'http' },
  { path: '/api/project-bundles/export', methods: ['POST'], kind: 'http' },
  { path: '/api/project-bundles/import', methods: ['POST'], kind: 'http' },
  { path: '/api/project-bundles', methods: ['GET'], kind: 'http' },
  { path: '/api/project-bundles/:identifier/document', methods: ['GET'], kind: 'http' },
  { path: '/api/project-bundles/:identifier', methods: ['GET'], kind: 'http' },
  { path: '/api/personalities', methods: ['GET'], kind: 'http' },
  { path: '/api/profiles', methods: ['GET', 'POST'], kind: 'http' },
  { path: '/api/profiles/:profile_id', methods: ['GET', 'PUT', 'DELETE'], kind: 'http' },
  { path: '/api/profiles/:profile_id/image', methods: ['GET', 'PUT'], kind: 'http' },
  { path: '/api/profiles/:profile_id/audio', methods: ['GET', 'PUT'], kind: 'http' },
  { path: '/api/profiles/:profile_id/usage', methods: ['GET'], kind: 'http' },
  { path: '/api/profiles/:profile_id/lock', methods: ['POST'], kind: 'http' },
  { path: '/api/profiles/:profile_id/unlock', methods: ['POST'], kind: 'http' },
  { path: '/api/profiles/:profile_id/consent', methods: ['POST', 'DELETE'], kind: 'http' },
  { path: '/api/profiles/:profile_id/attestation', methods: ['POST', 'DELETE'], kind: 'http' },
  { path: '/api/export/record', methods: ['POST'], kind: 'http' },
  { path: '/api/export/history', methods: ['GET'], kind: 'http' },
  { path: '/api/export/history/:export_id', methods: ['DELETE'], kind: 'http' },
  { path: '/api/glossary/:project_id', methods: ['GET', 'POST', 'DELETE'], kind: 'http' },
  { path: '/api/glossary/:project_id/:term_id', methods: ['PUT', 'DELETE'], kind: 'http' },
  { path: '/api/glossary/:project_id/auto-extract', methods: ['POST'], kind: 'http' },
  { path: '/api/pronunciation', methods: ['GET', 'POST'], kind: 'http' },
  { path: '/api/pronunciation/:entry_id', methods: ['PUT', 'DELETE'], kind: 'http' },
  { path: '/api/pronunciation/test', methods: ['POST'], kind: 'http' },
  { path: '/api/pronunciation/export', methods: ['GET'], kind: 'http' },
  { path: '/api/pronunciation/import', methods: ['POST'], kind: 'http' },
  { path: '/api/design/describe', methods: ['POST'], kind: 'http' },
  { path: '/api/profile-images/search', methods: ['GET'], kind: 'http' },
  { path: '/api/audiobook/plan', methods: ['POST'], kind: 'http' },
  { path: '/api/audiobook/import', methods: ['POST'], kind: 'http' },
  { path: '/api/audiobook/cover', methods: ['POST'], kind: 'http' },
  { path: '/api/audiobook/preview', methods: ['POST'], kind: 'http' },
  { path: '/api/audiobook', methods: ['POST'], kind: 'http' },
  { path: '/api/audiobook/jobs', methods: ['GET'], kind: 'http' },
  { path: '/api/audiobook/resume/:job_id', methods: ['POST'], kind: 'http' },
  { path: '/api/longform/render', methods: ['POST'], kind: 'http' },
  { path: '/api/longform/jobs', methods: ['GET'], kind: 'http' },
  { path: '/api/longform/jobs/:job_id', methods: ['DELETE'], kind: 'http' },
  { path: '/api/dub/parse-subtitle-text', methods: ['POST'], kind: 'http' },
  { path: '/api/dub/history', methods: ['GET', 'DELETE'], kind: 'http' },
  { path: '/api/dub/upload', methods: ['POST'], kind: 'http' },
  { path: '/api/dub/ingest-url', methods: ['POST'], kind: 'http' },
  { path: '/api/dub/translate', methods: ['POST'], kind: 'http' },
  { path: '/api/dub/agent-fit', methods: ['POST'], kind: 'http' },
  { path: '/api/dub/:action/:job_id', methods: ['GET', 'POST', 'DELETE'], kind: 'http' },
  { path: '/api/dub/:action/:job_id/:item', methods: ['GET'], kind: 'http' },
  { path: '/api/preview/upload', methods: ['POST'], kind: 'http' },
  { path: '/api/preview/:filename', methods: ['GET'], kind: 'http' },
  { path: '/api/tasks/stream/:task_id', methods: ['GET'], kind: 'http' },
  { path: '/api/tasks/cancel/:task_id', methods: ['POST'], kind: 'http' },
  { path: '/api/jobs', methods: ['GET'], kind: 'http' },
  { path: '/api/jobs/:job_id', methods: ['GET'], kind: 'http' },
  { path: '/api/jobs/:job_id/events', methods: ['GET'], kind: 'http' },
  { path: '/api/gallery/categories', methods: ['GET'], kind: 'http' },
  { path: '/api/gallery/voices', methods: ['GET'], kind: 'http' },
  { path: '/api/gallery/voices/:voice_id', methods: ['GET', 'PATCH', 'DELETE'], kind: 'http' },
  { path: '/api/gallery/search/youtube', methods: ['POST'], kind: 'http' },
  { path: '/api/gallery/download', methods: ['POST'], kind: 'http' },
  { path: '/api/gallery/upload', methods: ['POST'], kind: 'http' },
  { path: '/api/gallery/voices/:voice_id/save-as-profile', methods: ['POST'], kind: 'http' },
  { path: '/api/gallery/voices/:voice_id/preview', methods: ['GET'], kind: 'http' },
  { path: '/api/gallery/voices/batch-delete', methods: ['POST'], kind: 'http' },
  { path: '/api/gallery/voices/:voice_id/to-profile', methods: ['POST'], kind: 'http' },
  { path: '/api/archetypes/categories', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/previews/status', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/previews', methods: ['PUT'], kind: 'http' },
  { path: '/api/archetypes/previews/check', methods: ['POST'], kind: 'http' },
  { path: '/api/archetypes', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/:archetype_id', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/:archetype_id/preview/state', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/:archetype_id/preview', methods: ['GET'], kind: 'http' },
  { path: '/api/archetypes/:archetype_id/use', methods: ['POST'], kind: 'http' },
  { path: '/api/media-tools/status', methods: ['GET'], kind: 'http' },
  { path: '/api/batch/enqueue', methods: ['POST'], kind: 'http' },
  { path: '/api/batch/jobs', methods: ['GET'], kind: 'http' },
  { path: '/api/batch/jobs/:job_id', methods: ['GET', 'DELETE'], kind: 'http' },
  { path: '/api/batch/jobs/:job_id/cancel', methods: ['POST'], kind: 'http' },
  { path: '/api/batch/jobs/:job_id/retry', methods: ['POST'], kind: 'http' },
  { path: '/api/batch/download/:job_id/:lang', methods: ['GET'], kind: 'http' },
  { path: '/api/stats/usage', methods: ['GET'], kind: 'http' },
  { path: '/api/history', methods: ['GET', 'DELETE'], kind: 'http' },
  { path: '/api/history/:history_id/starred', methods: ['PUT'], kind: 'http' },
  { path: '/api/history/:history_id', methods: ['DELETE'], kind: 'http' },
  { path: '/api/dictation/readiness', methods: ['GET'], kind: 'http' },
  { path: '/api/dictation/prefs', methods: ['GET', 'POST', 'PUT'], kind: 'http' },
  { path: '/api/transcribe', methods: ['POST'], kind: 'http' },
  { path: '/api/clean-audio', methods: ['POST'], kind: 'http' },
  { path: '/api/convert', methods: ['POST'], kind: 'http' },
  { path: '/api/tools/probe', methods: ['POST'], kind: 'http' },
  { path: '/api/tools/direction', methods: ['POST'], kind: 'http' },
  { path: '/api/tools/rate-fit', methods: ['POST'], kind: 'http' },
  { path: '/api/tools/incremental', methods: ['POST'], kind: 'http' },
  { path: '/api/tools/effects', methods: ['GET'], kind: 'http' },
  { path: '/api/reference/import-url', methods: ['POST'], kind: 'http' },
  { path: '/api/api/settings/analytics', methods: ['GET', 'POST', 'PUT'], kind: 'http' },
  { path: '/api/api/settings/history-retention', methods: ['GET', 'POST', 'PUT'], kind: 'http' },
  { path: '/api/api/settings/dictation-refinement', methods: ['GET', 'POST', 'PUT'], kind: 'http' },
  { path: '/api/ws/events', kind: 'websocket' },
  { path: '/api/ws/transcribe', kind: 'websocket' },
]);

export const VOICESTUDIO_TUNNEL_ROUTES: readonly RemoteTunnelRouteRule[] = Object.freeze(
  VOICESTUDIO_MANIFEST_TUNNEL_ROUTES.map((entry) =>
    Object.freeze({
      path: entry.path,
      methods: Object.freeze(entry.kind === 'websocket' ? [] : [...(entry.methods ?? [])]),
      websocket: entry.kind === 'websocket',
    }),
  ),
);

// Exact per-action backend allowlist enforced right before forwarding to BackendSupervisor,
// preventing any unintended `/dub/:action/...` path from reaching FastAPI.
const EXACT_BACKEND_HTTP_ROUTES: readonly (readonly [string, string])[] = [
  ['GET', '/health'],
  ['GET', '/engines'],
  ['POST', '/generate'],
  ['POST', '/generate/recover'],
  ['GET', '/audio/{filename:path}'],
  ['GET', '/watermark/status'],
  ['POST', '/watermark/settings'],
  ['GET', '/projects'],
  ['GET', '/projects/{project_id}'],
  ['POST', '/projects'],
  ['PUT', '/projects/{project_id}'],
  ['PATCH', '/projects/{project_id}'],
  ['DELETE', '/projects/{project_id}'],
  ['POST', '/project-bundles/export'],
  ['POST', '/project-bundles/import'],
  ['GET', '/project-bundles'],
  ['GET', '/project-bundles/{identifier}/document'],
  ['GET', '/project-bundles/{identifier}'],
  ['GET', '/personalities'],
  ['GET', '/profiles'],
  ['POST', '/profiles'],
  ['GET', '/profiles/{profile_id}'],
  ['GET', '/profiles/{profile_id}/image'],
  ['PUT', '/profiles/{profile_id}/image'],
  ['PUT', '/profiles/{profile_id}'],
  ['PUT', '/profiles/{profile_id}/audio'],
  ['GET', '/profiles/{profile_id}/usage'],
  ['GET', '/profiles/{profile_id}/audio'],
  ['POST', '/profiles/{profile_id}/lock'],
  ['POST', '/profiles/{profile_id}/unlock'],
  ['POST', '/profiles/{profile_id}/consent'],
  ['DELETE', '/profiles/{profile_id}/consent'],
  ['POST', '/profiles/{profile_id}/attestation'],
  ['DELETE', '/profiles/{profile_id}/attestation'],
  ['DELETE', '/profiles/{profile_id}'],
  ['POST', '/export/record'],
  ['GET', '/export/history'],
  ['DELETE', '/export/history/{export_id}'],
  ['GET', '/glossary/{project_id}'],
  ['POST', '/glossary/{project_id}'],
  ['PUT', '/glossary/{project_id}/{term_id}'],
  ['DELETE', '/glossary/{project_id}/{term_id}'],
  ['DELETE', '/glossary/{project_id}'],
  ['POST', '/glossary/{project_id}/auto-extract'],
  ['GET', '/pronunciation'],
  ['POST', '/pronunciation'],
  ['PUT', '/pronunciation/{entry_id}'],
  ['DELETE', '/pronunciation/{entry_id}'],
  ['POST', '/pronunciation/test'],
  ['GET', '/pronunciation/export'],
  ['POST', '/pronunciation/import'],
  ['POST', '/design/describe'],
  ['GET', '/profile-images/search'],
  ['POST', '/audiobook/plan'],
  ['POST', '/audiobook/import'],
  ['POST', '/audiobook/cover'],
  ['POST', '/audiobook/preview'],
  ['POST', '/audiobook'],
  ['POST', '/longform/render'],
  ['GET', '/audiobook/jobs'],
  ['POST', '/audiobook/resume/{job_id}'],
  ['POST', '/dub/parse-subtitle-text'],
  ['POST', '/dub/import-srt/{job_id}'],
  ['POST', '/dub/use-downloaded-captions/{job_id}'],
  ['POST', '/dub/cleanup-segments/{job_id}'],
  ['POST', '/dub/sync-transcript/{job_id}'],
  ['POST', '/dub/abort/{job_id}'],
  ['GET', '/dub/history'],
  ['DELETE', '/dub/history'],
  ['DELETE', '/dub/history/{history_id}'],
  ['POST', '/preview/upload'],
  ['GET', '/preview/{filename}'],
  ['POST', '/dub/upload'],
  ['POST', '/dub/ingest-url'],
  ['GET', '/tasks/stream/{task_id}'],
  ['GET', '/jobs'],
  ['GET', '/jobs/{job_id}'],
  ['GET', '/jobs/{job_id}/events'],
  ['POST', '/tasks/cancel/{task_id}'],
  ['GET', '/dub/tracks/{job_id}'],
  ['GET', '/dub/segments-text/{job_id}'],
  ['GET', '/dub/download/{job_id}'],
  ['GET', '/dub/download/{job_id}/{filename}'],
  ['GET', '/dub/media/{job_id}'],
  ['GET', '/dub/preview-video/{job_id}'],
  ['GET', '/dub/onsets/{job_id}'],
  ['POST', '/dub/prosody-mirror/{job_id}'],
  ['GET', '/dub/thumb/{job_id}'],
  ['GET', '/dub/audio/{job_id}'],
  ['GET', '/dub/preview/{job_id}/{segment_index}'],
  ['POST', '/dub/qc/{job_id}'],
  ['GET', '/dub/download-audio/{job_id}'],
  ['GET', '/dub/download-audio/{job_id}/{filename}'],
  ['GET', '/dub/txt/{job_id}'],
  ['GET', '/dub/srt/{job_id}'],
  ['GET', '/dub/srt/{job_id}/{filename}'],
  ['GET', '/dub/vtt/{job_id}'],
  ['GET', '/dub/vtt/{job_id}/{filename}'],
  ['GET', '/dub/ass/{job_id}'],
  ['GET', '/dub/ass/{job_id}/{filename}'],
  ['GET', '/dub/export-segments/{job_id}'],
  ['GET', '/dub/download-mp3/{job_id}'],
  ['GET', '/dub/download-mp3/{job_id}/{filename}'],
  ['GET', '/dub/export-stems/{job_id}'],
  ['GET', '/longform/jobs'],
  ['DELETE', '/longform/jobs/{job_id}'],
  ['GET', '/gallery/categories'],
  ['GET', '/gallery/voices'],
  ['GET', '/gallery/voices/{voice_id}'],
  ['DELETE', '/gallery/voices/{voice_id}'],
  ['POST', '/gallery/search/youtube'],
  ['POST', '/gallery/download'],
  ['POST', '/gallery/upload'],
  ['POST', '/gallery/voices/{voice_id}/save-as-profile'],
  ['GET', '/gallery/voices/{voice_id}/preview'],
  ['PATCH', '/gallery/voices/{voice_id}'],
  ['POST', '/gallery/voices/batch-delete'],
  ['POST', '/gallery/voices/{voice_id}/to-profile'],
  ['GET', '/archetypes/categories'],
  ['GET', '/archetypes/previews/status'],
  ['PUT', '/archetypes/previews'],
  ['POST', '/archetypes/previews/check'],
  ['GET', '/archetypes'],
  ['GET', '/archetypes/{archetype_id}'],
  ['GET', '/archetypes/{archetype_id}/preview/state'],
  ['GET', '/archetypes/{archetype_id}/preview'],
  ['POST', '/archetypes/{archetype_id}/use'],
  ['GET', '/media-tools/status'],
  ['POST', '/batch/enqueue'],
  ['GET', '/batch/jobs'],
  ['GET', '/batch/jobs/{job_id}'],
  ['POST', '/batch/jobs/{job_id}/cancel'],
  ['POST', '/batch/jobs/{job_id}/retry'],
  ['DELETE', '/batch/jobs/{job_id}'],
  ['GET', '/batch/download/{job_id}/{lang}'],
  ['GET', '/stats/usage'],
  ['GET', '/history'],
  ['PUT', '/history/{history_id}/starred'],
  ['DELETE', '/history'],
  ['DELETE', '/history/{history_id}'],
  ['GET', '/dictation/readiness'],
  ['GET', '/dictation/prefs'],
  ['POST', '/dictation/prefs'],
  ['PUT', '/dictation/prefs'],
  ['POST', '/transcribe'],
  ['POST', '/dub/preview-segment/{job_id}'],
  ['GET', '/dub/transcribe-stream/{job_id}'],
  ['POST', '/dub/translate'],
  ['POST', '/dub/agent-fit'],
  ['POST', '/dub/generate/{job_id}'],
  ['POST', '/clean-audio'],
  ['POST', '/convert'],
  ['POST', '/tools/probe'],
  ['POST', '/tools/direction'],
  ['POST', '/tools/rate-fit'],
  ['POST', '/tools/incremental'],
  ['GET', '/tools/effects'],
  ['POST', '/reference/import-url'],
  ['GET', '/api/settings/analytics'],
  ['POST', '/api/settings/analytics'],
  ['PUT', '/api/settings/analytics'],
  ['GET', '/api/settings/history-retention'],
  ['POST', '/api/settings/history-retention'],
  ['PUT', '/api/settings/history-retention'],
  ['GET', '/api/settings/dictation-refinement'],
  ['POST', '/api/settings/dictation-refinement'],
  ['PUT', '/api/settings/dictation-refinement'],
];

const ADMITTED_BACKEND_HTTP = EXACT_BACKEND_HTTP_ROUTES.map(
  ([method, pattern]) =>
    [
      method,
      new RegExp(
        '^' +
          pattern.replace(/\{[^}]+:path\}/g, '.+').replace(/\{[^}]+\}/g, '[^/]+') +
          '$',
      ),
    ] as const,
);

const ADMITTED_BACKEND_WS_PATHS = new Set(['/ws/events', '/ws/transcribe']);

export function stripTunnelApiPrefix(rawUrl: string): string | null {
  if (!rawUrl.startsWith('/api/')) return null;
  const rest = rawUrl.slice(4);
  if (!rest.startsWith('/') || rest.startsWith('//')) return null;
  return rest;
}

export function isAdmittedBackendHttpRequest(method: string, backendUrl: string): boolean {
  if (
    backendUrl.length > 4096 ||
    !backendUrl.startsWith('/') ||
    backendUrl.startsWith('//') ||
    backendUrl.includes('\\') ||
    backendUrl.includes('#')
  ) {
    return false;
  }
  const pathname = backendUrl.split('?', 1)[0] ?? '';
  if (/%(?:5c|00|25|2e|2f)/i.test(pathname)) {
    return false;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  if (decoded.split('/').some((part) => part === '.' || part === '..')) {
    return false;
  }
  const upperMethod = method.toUpperCase();
  return ADMITTED_BACKEND_HTTP.some(([verb, pattern]) => verb === upperMethod && pattern.test(pathname));
}

export function buildBackendWebSocketPath(rawUrl: string, workerSecret: string): string | null {
  const stripped = stripTunnelApiPrefix(rawUrl);
  if (!stripped || stripped.includes('\\') || stripped.includes('#')) return null;
  let parsed: URL;
  try {
    parsed = new URL(stripped, 'http://127.0.0.1');
  } catch {
    return null;
  }
  if (!ADMITTED_BACKEND_WS_PATHS.has(parsed.pathname)) return null;
  parsed.searchParams.delete('worker_token');
  parsed.searchParams.set('worker_token', workerSecret);
  return `${parsed.pathname}${parsed.search}`;
}

export type TunnelAuthForwarder = Readonly<{
  baseUrl: string;
  close: () => Promise<void>;
}>;

const REJECTED_BROWSER_HEADERS = new Set(['origin', 'referer', 'cookie', 'authorization']);

function isLoopbackAddress(remoteAddress: string | undefined): boolean {
  return remoteAddress === '127.0.0.1' || remoteAddress === '::ffff:127.0.0.1';
}

function hasForbiddenBrowserHeader(headers: IncomingHttpHeaders): boolean {
  for (const key of Object.keys(headers)) {
    const lower = key.toLowerCase();
    if (REJECTED_BROWSER_HEADERS.has(lower) || lower.startsWith('sec-fetch-')) {
      return true;
    }
  }
  return false;
}

function buildForwardedHeaders(
  incoming: IncomingHttpHeaders,
  targetHost: string,
  workerSecret: string,
  preserveUpgradeHeaders: boolean,
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [rawKey, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    const key = rawKey.toLowerCase();
    if (
      key === 'x-voicestudio-worker' ||
      key === 'host' ||
      REJECTED_BROWSER_HEADERS.has(key) ||
      key.startsWith('sec-fetch-')
    ) {
      continue;
    }
    if (
      !preserveUpgradeHeaders &&
      (key === 'connection' || key === 'upgrade' || key === 'keep-alive')
    ) {
      continue;
    }
    out[key] = value;
  }
  out.host = targetHost;
  out['x-voicestudio-worker'] = workerSecret;
  return out;
}

/**
 * Localhost-only reverse proxy used exclusively as the `baseUrl` target of Kit's
 * `startLocalAppTunnel()`. Enforces VoiceStudio's exact manifest + per-action route
 * allowlist, strips the `/api` browser transport prefix, injects `X-VoiceStudio-Worker`
 * for HTTP requests, and injects `?worker_token=<secret>` on `/ws/events` & `/ws/transcribe`.
 */
export async function createTunnelAuthForwarder(options: {
  readonly targetOrigin: string;
  readonly workerSecret: string;
  readonly routes?: readonly RemoteTunnelRouteRule[];
}): Promise<TunnelAuthForwarder> {
  const target = new URL(options.targetOrigin);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port) {
    throw new Error('Tunnel auth forwarder targetOrigin must be http://127.0.0.1:<port>');
  }
  if (!options.workerSecret) {
    throw new Error('Tunnel auth forwarder requires a non-empty workerSecret');
  }
  const routes = options.routes ?? VOICESTUDIO_TUNNEL_ROUTES;
  const targetPort = Number(target.port);
  const targetHost = target.host;
  let boundHost = '';
  let closed = false;
  const activeUpgradeSockets = new Set<Duplex>();

  const isAuthorizedTunnelRequest = (
    req: IncomingMessage,
    streamKind: typeof REMOTE_TUNNEL_STREAM_KIND.HTTP | typeof REMOTE_TUNNEL_STREAM_KIND.WEBSOCKET,
  ): boolean => {
    if (closed) return false;
    if (!isLoopbackAddress(req.socket.remoteAddress)) return false;
    if (!boundHost || req.headers.host !== boundHost) return false;
    if (hasForbiddenBrowserHeader(req.headers)) return false;
    const method = (req.method ?? 'GET').toUpperCase();
    const pathAndQuery = req.url ?? '';
    return matchTunnelRoute(routes, streamKind, method, pathAndQuery);
  };

  const server: Server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
    const rawUrl = req.url ?? '';
    const method = (req.method ?? 'GET').toUpperCase();
    const backendPath = stripTunnelApiPrefix(rawUrl);
    if (
      !isAuthorizedTunnelRequest(req, REMOTE_TUNNEL_STREAM_KIND.HTTP) ||
      !backendPath ||
      !isAdmittedBackendHttpRequest(method, backendPath)
    ) {
      res.writeHead(403, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify({ error: 'Route forbidden by Nimi tunnel allowlist.' }));
      return;
    }

    const upstreamReq = http.request(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        method,
        path: backendPath,
        headers: buildForwardedHeaders(req.headers, targetHost, options.workerSecret, false),
      },
      (upstreamRes) => {
        if (res.destroyed) {
          upstreamRes.destroy();
          return;
        }
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );

    upstreamReq.on('error', () => {
      if (!res.headersSent && !res.destroyed) {
        res.writeHead(502, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        });
        res.end(JSON.stringify({ error: 'Local VoiceStudio backend unavailable.' }));
      } else if (!res.destroyed) {
        res.destroy();
      }
    });
    req.on('aborted', () => upstreamReq.destroy());
    res.on('close', () => {
      if (!res.writableFinished) upstreamReq.destroy();
    });
    req.pipe(upstreamReq);
  });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = req.url ?? '';
    const backendWsPath = buildBackendWebSocketPath(rawUrl, options.workerSecret);
    if (!isAuthorizedTunnelRequest(req, REMOTE_TUNNEL_STREAM_KIND.WEBSOCKET) || !backendWsPath) {
      socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
      return;
    }

    activeUpgradeSockets.add(socket);
    const untrackClient = () => activeUpgradeSockets.delete(socket);
    socket.once('close', untrackClient);

    const upstreamReq = http.request({
      hostname: '127.0.0.1',
      port: targetPort,
      method: 'GET',
      path: backendWsPath,
      headers: buildForwardedHeaders(req.headers, targetHost, options.workerSecret, true),
    });

    upstreamReq.on('upgrade', (upstreamRes, upstreamSocket, upstreamHead) => {
      if (closed || socket.destroyed) {
        upstreamSocket.destroy();
        return;
      }
      activeUpgradeSockets.add(upstreamSocket);
      const statusLine = `HTTP/1.1 ${upstreamRes.statusCode ?? 101} ${upstreamRes.statusMessage || 'Switching Protocols'}\r\n`;
      let rawHeaders = '';
      for (let i = 0; i < upstreamRes.rawHeaders.length; i += 2) {
        rawHeaders += `${upstreamRes.rawHeaders[i]}: ${upstreamRes.rawHeaders[i + 1]}\r\n`;
      }
      socket.write(`${statusLine}${rawHeaders}\r\n`);
      if (upstreamHead.byteLength > 0) socket.write(upstreamHead);
      if (head.byteLength > 0) upstreamSocket.write(head);
      upstreamSocket.pipe(socket);
      socket.pipe(upstreamSocket);

      const teardown = () => {
        activeUpgradeSockets.delete(socket);
        activeUpgradeSockets.delete(upstreamSocket);
        if (!socket.destroyed) socket.destroy();
        if (!upstreamSocket.destroyed) upstreamSocket.destroy();
      };
      socket.on('error', teardown);
      upstreamSocket.on('error', teardown);
      socket.on('close', teardown);
      upstreamSocket.on('close', teardown);
    });

    upstreamReq.on('response', (upstreamRes) => {
      upstreamRes.resume();
      activeUpgradeSockets.delete(socket);
      if (!socket.destroyed) {
        socket.end(
          `HTTP/1.1 ${upstreamRes.statusCode ?? 502} Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`,
        );
      }
    });

    upstreamReq.on('error', () => {
      activeUpgradeSockets.delete(socket);
      if (!socket.destroyed) {
        socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
      }
    });

    upstreamReq.end();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      const addr = server.address() as AddressInfo | null;
      if (!addr || addr.port < 1) {
        reject(new Error('Failed to bind tunnel auth forwarder'));
        return;
      }
      boundHost = `127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  return Object.freeze({
    baseUrl: `http://${boundHost}`,
    close: async () => {
      if (closed) return;
      closed = true;
      for (const upgradedSocket of activeUpgradeSockets) {
        try {
          upgradedSocket.destroy();
        } catch {
          // ignore
        }
      }
      activeUpgradeSockets.clear();
      try {
        server.closeAllConnections();
      } catch {
        // ignore if already closed
      }
      await new Promise<void>((resolve) => {
        try {
          server.close(() => resolve());
        } catch {
          resolve();
        }
      });
    },
  });
}
