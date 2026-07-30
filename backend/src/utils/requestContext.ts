import { AsyncLocalStorage } from 'async_hooks';

/**
 * Threads per-request metadata (client IP, request id) down to the service layer
 * without changing every service signature.
 *
 * `audit_log.ip_address` existed from the first migration but was never populated,
 * because services have no access to `req`. AsyncLocalStorage keeps the audit write
 * sites unchanged apart from one `getClientIp()` call.
 */
export interface RequestContext {
  clientIp?: string;
  requestId?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getClientIp(): string | undefined {
  return requestContext.getStore()?.clientIp;
}

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

/**
 * Resolves the caller's IP, preferring the left-most X-Forwarded-For entry (the
 * original client) over the socket address, which behind a proxy is the proxy itself.
 * Only trust this when the app runs behind a proxy you control — see `trust proxy`
 * in app.ts.
 */
export function resolveClientIp(headers: Record<string, unknown>, socketAddress?: string): string | undefined {
  const forwarded = headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof raw === 'string' && raw.length > 0) {
    return raw.split(',')[0].trim();
  }
  return socketAddress;
}
