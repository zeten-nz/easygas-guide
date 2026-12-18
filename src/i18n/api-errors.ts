import type { TFunc } from './i18n';
import type { MessageKey } from './types';

/**
 * Maps STABLE backend error codes (from the API's `{ code, message }` payload) to
 * localized message keys. The server's own `message` is Uzbek-only, so for other
 * locales we must translate by code here rather than echoing the server text.
 * Unknown codes fall back to a localized generic message — a raw backend string,
 * internal enum, or technical code is never shown to the user.
 */
const CODE_TO_KEY: Record<string, MessageKey> = {
  INVALID_CREDENTIALS: 'error.INVALID_CREDENTIALS',
  INVALID_CURRENT_PASSWORD: 'error.INVALID_CURRENT_PASSWORD',
  PASSWORD_REUSE: 'error.PASSWORD_REUSE',
  TEMP_PASSWORD_EXPIRED: 'error.TEMP_PASSWORD_EXPIRED',
  INVALID_BRANCH: 'error.INVALID_BRANCH',
  VALIDATION_ERROR: 'error.VALIDATION_ERROR',
  TOO_MANY_REQUESTS: 'error.TOO_MANY_REQUESTS',
  NETWORK_ERROR: 'error.NETWORK_ERROR',
  NOT_FOUND: 'error.NOT_FOUND',
  FORBIDDEN: 'error.FORBIDDEN',
  DUPLICATE: 'error.DUPLICATE',
  CONFLICT_RETRY: 'error.CONFLICT_RETRY',
  STEP_STATE_CHANGED: 'error.STEP_STATE_CHANGED',
  JOB_STATE_CHANGED: 'error.JOB_STATE_CHANGED',
  STORAGE_UNAVAILABLE: 'error.STORAGE_UNAVAILABLE',
  CRITICAL_RISK_UNRESOLVED: 'error.CRITICAL_RISK_UNRESOLVED',
  REQUIRED_PHOTOS_MISSING: 'error.REQUIRED_PHOTOS_MISSING',
  CUSTOMER_SIGNATURE_REQUIRED: 'error.CUSTOMER_SIGNATURE_REQUIRED',
  CHECKLIST_INCOMPLETE: 'error.CHECKLIST_INCOMPLETE',
  STOP_APPROVAL_PENDING: 'error.STOP_APPROVAL_PENDING',
  STOP_REJECTED: 'error.STOP_REJECTED',
  RISK_POLICY_NOT_APPROVED: 'error.RISK_POLICY_NOT_APPROVED',
  TEMPLATE_HAS_HISTORY: 'error.TEMPLATE_HAS_HISTORY',
  STOP_SELF_DECISION: 'error.STOP_SELF_DECISION',
  STOP_NOT_YOUR_TEAM: 'error.STOP_NOT_YOUR_TEAM',
  INVALID_MASTER: 'error.INVALID_MASTER',
  MASTER_BRANCH_MISMATCH: 'error.MASTER_BRANCH_MISMATCH',
};

/** Returns a localized, user-safe message for an API error code. */
export function localizeApiError(code: string | undefined | null, t: TFunc): string {
  const key = code ? CODE_TO_KEY[code] : undefined;
  return key ? t(key) : t('error.fallback');
}
