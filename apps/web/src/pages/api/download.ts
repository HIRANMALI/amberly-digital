import type { APIRoute } from 'astro';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';

function isAllowedRemoteUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const GET: APIRoute = async (context) => {
  const rl = await checkRateLimit(context, { prefix: 'download', limit: 30, windowSeconds: 60 });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl);
  }

  const urlParams = new URL(context.request.url).searchParams;
  const targetUrl = urlParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'Missing url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...rl.headers }
    });
  }

  if (!isAllowedRemoteUrl(targetUrl)) {
    return new Response(JSON.stringify({ error: 'Invalid or disallowed download URL' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...rl.headers }
    });
  }

  try {
    const response = await fetch(targetUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch remote url: ${response.statusText}`);
    }

    const contentType = response.headers.get('Content-Type') || 'application/octet-stream';
    const blob = await response.blob();

    let ext = 'png';
    if (contentType.includes('video/mp4') || targetUrl.endsWith('.mp4')) ext = 'mp4';
    else if (contentType.includes('image/jpeg') || targetUrl.endsWith('.jpg') || targetUrl.endsWith('.jpeg')) ext = 'jpg';
    else if (contentType.includes('image/gif') || targetUrl.endsWith('.gif')) ext = 'gif';
    else if (contentType.includes('image/webp') || targetUrl.endsWith('.webp')) ext = 'webp';

    const filename = `download-${Date.now()}.${ext}`;

    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        ...rl.headers
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Failed to download file' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...rl.headers }
    });
  }
};
