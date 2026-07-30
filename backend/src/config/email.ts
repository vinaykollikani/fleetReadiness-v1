import { Resend } from 'resend';
import logger from '../utils/logger';

const log = logger.child({ module: 'email' });

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const FROM = process.env.EMAIL_FROM || 'Fleet Readiness <no-reply@fleetreadiness.app>';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Sends an email, or logs it when RESEND_API_KEY is unset (dev and test).
 *
 * Never throws. Email is a side effect of an operation the user already completed —
 * a provider outage must not roll back an assignment or fail a password change. The
 * caller's request succeeds either way and the failure is logged for follow-up.
 *
 * Only the recipient and subject are logged, never the body: notification bodies
 * carry asset names, case details, and reset links.
 */
export async function sendEmail(options: EmailOptions): Promise<void> {
  if (!resend) {
    log.info({ to: options.to, subject: options.subject }, '[email stub] not sent (RESEND_API_KEY unset)');
    return;
  }

  try {
    await resend.emails.send({
      from: FROM,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text ?? '',
    });
    log.info({ to: options.to, subject: options.subject }, 'Email sent');
  } catch (err) {
    log.error({ err, to: options.to, subject: options.subject }, 'Email send failed');
  }
}
