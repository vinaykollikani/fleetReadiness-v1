/**
 * Transactional email templates. Each returns { subject, html, text } so callers
 * hand the result straight to sendEmail().
 *
 * Plain-string HTML rather than a rendering library: these are five short, stable
 * emails and a template engine would be more machinery than the problem needs.
 * Every interpolated value passes through escapeHtml, since asset names, case
 * titles, and user names are all user-supplied.
 */

const WEB_URL = process.env.WEB_URL || 'http://localhost:3001';

const BRAND = '#2563eb';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Wraps body content in the shared shell so every email looks like the same product. */
function layout(heading: string, bodyHtml: string, cta?: { label: string; url: string }): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 32px;border-bottom:1px solid #e5e7eb;">
                <span style="font-size:16px;font-weight:700;color:#111827;">Fleet Readiness</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#111827;">${escapeHtml(heading)}</h1>
                ${bodyHtml}
                ${
                  cta
                    ? `<p style="margin:28px 0 0;">
                         <a href="${escapeHtml(cta.url)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(cta.label)}</a>
                       </p>`
                    : ''
                }
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;border-top:1px solid #e5e7eb;background:#fafafa;">
                <p style="margin:0;font-size:12px;color:#6b7280;">
                  You received this because you have a Fleet Readiness account.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#374151;">${text}</p>`;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function assignmentEmail(data: {
  recipientName: string;
  caseNumber?: string;
  workOrderNumber?: string;
  assetName: string;
  priority: string;
  slaDeadline?: Date | string | null;
  entityId?: string;
}): RenderedEmail {
  const isCase = Boolean(data.caseNumber);
  const reference = data.caseNumber || data.workOrderNumber || '';
  const label = isCase ? 'case' : 'work order';
  const url = `${WEB_URL}/${isCase ? 'cases' : 'work-orders'}/${data.entityId ?? ''}`;
  const due = data.slaDeadline ? new Date(data.slaDeadline).toUTCString() : null;

  return {
    subject: `New ${label} assigned: ${reference}`,
    html: layout(
      `You've been assigned ${reference}`,
      [
        paragraph(`Hi ${escapeHtml(data.recipientName)},`),
        paragraph(`You've been assigned <strong>${escapeHtml(reference)}</strong> for asset <strong>${escapeHtml(data.assetName)}</strong>.`),
        paragraph(`Priority: <strong>${escapeHtml(data.priority)}</strong>`),
        due ? paragraph(`Due by: <strong>${escapeHtml(due)}</strong>`) : '',
      ].join(''),
      { label: `View ${label}`, url }
    ),
    text:
      `Hi ${data.recipientName},\n\n` +
      `You've been assigned ${reference} for asset ${data.assetName}.\n` +
      `Priority: ${data.priority}\n` +
      (due ? `Due by: ${due}\n` : '') +
      `\nView it here: ${url}\n`,
  };
}

export function lowStockEmail(data: {
  recipientName: string;
  partName: string;
  partNumber?: string | null;
  quantityAvailable: number;
  reorderThreshold: number;
}): RenderedEmail {
  const identifier = data.partNumber ? `${data.partName} (${data.partNumber})` : data.partName;

  return {
    subject: `Low stock alert: ${data.partName}`,
    html: layout(
      'Stock has reached its reorder threshold',
      [
        paragraph(`Hi ${escapeHtml(data.recipientName)},`),
        paragraph(`<strong>${escapeHtml(identifier)}</strong> is at or below its reorder threshold.`),
        paragraph(`Available: <strong>${data.quantityAvailable}</strong> · Threshold: <strong>${data.reorderThreshold}</strong>`),
      ].join(''),
      { label: 'View inventory', url: `${WEB_URL}/inventory` }
    ),
    text:
      `Hi ${data.recipientName},\n\n` +
      `${identifier} is at or below its reorder threshold.\n` +
      `Available: ${data.quantityAvailable} (threshold: ${data.reorderThreshold})\n\n` +
      `View inventory: ${WEB_URL}/inventory\n`,
  };
}

export function slaBreachEmail(data: {
  recipientName: string;
  caseNumber: string;
  assetName: string;
  hoursOverdue: number;
  caseId: string;
}): RenderedEmail {
  return {
    subject: `SLA breached: ${data.caseNumber}`,
    html: layout(
      `${data.caseNumber} has breached its SLA`,
      [
        paragraph(`Hi ${escapeHtml(data.recipientName)},`),
        paragraph(`Case <strong>${escapeHtml(data.caseNumber)}</strong> for asset <strong>${escapeHtml(data.assetName)}</strong> is now <strong>${Math.round(data.hoursOverdue)} hours</strong> past its SLA deadline.`),
      ].join(''),
      { label: 'View case', url: `${WEB_URL}/cases/${data.caseId}` }
    ),
    text:
      `Hi ${data.recipientName},\n\n` +
      `Case ${data.caseNumber} (${data.assetName}) is ${Math.round(data.hoursOverdue)} hours past its SLA deadline.\n\n` +
      `View: ${WEB_URL}/cases/${data.caseId}\n`,
  };
}

export function certificationExpiryEmail(data: {
  recipientName: string;
  skillName: string;
  expiryDate: Date | string;
  daysRemaining: number;
}): RenderedEmail {
  const expiry = new Date(data.expiryDate).toDateString();

  return {
    subject: `Certification expiring in ${data.daysRemaining} days: ${data.skillName}`,
    html: layout(
      'A certification is about to expire',
      [
        paragraph(`Hi ${escapeHtml(data.recipientName)},`),
        paragraph(`Your <strong>${escapeHtml(data.skillName)}</strong> certification expires on <strong>${escapeHtml(expiry)}</strong> (${data.daysRemaining} days).`),
        paragraph('Renew it to stay eligible for assignments requiring this skill.'),
      ].join(''),
      { label: 'View profile', url: `${WEB_URL}/technicians` }
    ),
    text:
      `Hi ${data.recipientName},\n\n` +
      `Your ${data.skillName} certification expires on ${expiry} (${data.daysRemaining} days).\n`,
  };
}

export function passwordResetEmail(data: { resetUrl: string; expiresIn: string }): RenderedEmail {
  return {
    subject: 'Reset your Fleet Readiness password',
    html: layout(
      'Reset your password',
      [
        paragraph('We received a request to reset your password. Use the button below to choose a new one.'),
        paragraph(`This link expires in <strong>${escapeHtml(data.expiresIn)}</strong> and can only be used once.`),
        paragraph('If you did not request this, you can safely ignore this email — your password will not change.'),
      ].join(''),
      { label: 'Reset password', url: data.resetUrl }
    ),
    text:
      `Reset your Fleet Readiness password\n\n` +
      `Open this link to choose a new password (expires in ${data.expiresIn}, single use):\n` +
      `${data.resetUrl}\n\n` +
      `If you did not request this, ignore this email — your password will not change.\n`,
  };
}

export function welcomeEmail(data: { name: string; orgName: string; orgSlug: string }): RenderedEmail {
  const loginUrl = `${WEB_URL}/login`;

  return {
    subject: `Welcome to Fleet Readiness, ${data.name}`,
    html: layout(
      `${escapeHtml(data.orgName)} is ready`,
      [
        paragraph(`Hi ${escapeHtml(data.name)},`),
        paragraph(`Your organization <strong>${escapeHtml(data.orgName)}</strong> is set up and you've been made an admin.`),
        paragraph(`Your organization identifier is <strong>${escapeHtml(data.orgSlug)}</strong> — you'll need it to sign in, so keep it somewhere safe.`),
        paragraph('Start by adding a few assets, then invite your team from Settings.'),
      ].join(''),
      { label: 'Go to dashboard', url: loginUrl }
    ),
    text:
      `Hi ${data.name},\n\n` +
      `Your organization ${data.orgName} is set up and you've been made an admin.\n` +
      `Your organization identifier is: ${data.orgSlug} — you'll need it to sign in.\n\n` +
      `Sign in: ${loginUrl}\n`,
  };
}
