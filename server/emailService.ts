import nodemailer from 'nodemailer';
import { Resend } from 'resend';

export class EmailDeliveryError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 502, code = 'EMAIL_DELIVERY_FAILED') {
    super(message);
    this.name = 'EmailDeliveryError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface SendOtpEmailInput {
  toEmail: string;
  recipientName: string;
  otp: string;
}

function isConfiguredValue(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.startsWith('MY_')) return '';
  return trimmed;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOtpEmailContent(recipientName: string, otp: string): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(recipientName || 'Student');
  const safeOtp = escapeHtml(otp);
  const systemName = 'University Complaint Management System (UCMS)';
  const subject = 'Student Email Verification — University Complaint Management System';

  const text = [
    systemName,
    'Student Email Verification',
    '',
    `Hello ${recipientName || 'Student'},`,
    '',
    'Use the 6-digit verification code below to verify your email address and complete registration:',
    '',
    `    ${otp}`,
    '',
    'This verification code expires in 5 minutes and allows up to 5 verification attempts.',
    'Security Warning: Never share this verification code with anyone. UCMS staff will never ask for your OTP.',
    '',
    'If you did not initiate this registration, you may safely ignore this email.',
    '',
    '— University Complaint Management System Administration',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background-color:#0f172a;padding:22px 28px;">
                <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;font-weight:600;">
                  Official Campus Portal
                </div>
                <div style="font-size:19px;font-weight:700;color:#ffffff;margin-top:4px;">
                  ${systemName}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#0f172a;">
                  Student Email Verification
                </h1>
                <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#1e293b;">
                  Hello <strong>${safeName}</strong>,
                </p>
                <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                  Thank you for registering with the University Complaint Management System. Enter the 6-digit verification code below to verify your email address and activate your student account:
                </p>
                <div style="background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:18px 20px;text-align:center;margin:0 0 22px;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;margin-bottom:6px;font-weight:600;">
                    6-Digit Verification Code
                  </div>
                  <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.32em;color:#1d4ed8;padding-left:0.32em;">
                    ${safeOtp}
                  </div>
                </div>
                <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#334155;">
                  <strong>Expiration Notice:</strong> This verification code expires in <strong>5 minutes</strong> and allows a maximum of <strong>5 incorrect attempts</strong>.
                </p>
                <div style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 14px;margin:0;">
                  <p style="margin:0;font-size:12px;line-height:1.5;color:#991b1b;">
                    <strong>Security Warning:</strong> Never share this OTP with anyone. University administrators will never ask for your verification code. If you did not request this code, ignore this email.
                  </p>
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:12px;color:#64748b;">
                University Complaint Management System · Automated Security Notification
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html, text };
}

export async function sendOtpEmail(input: SendOtpEmailInput): Promise<void> {
  const resendKey = isConfiguredValue(process.env.RESEND_API_KEY);
  const sendgridKey = isConfiguredValue(process.env.SENDGRID_API_KEY);
  const smtpHost = isConfiguredValue(process.env.SMTP_HOST);
  const smtpUser = isConfiguredValue(process.env.SMTP_USER);
  const smtpPass = isConfiguredValue(process.env.SMTP_PASS);
  const emailFrom = isConfiguredValue(process.env.EMAIL_FROM) || smtpUser;

  const { subject, html, text } = buildOtpEmailContent(input.recipientName, input.otp);

  if (resendKey) {
    if (!emailFrom) {
      throw new EmailDeliveryError(
        'EMAIL_FROM environment variable is missing. Set EMAIL_FROM (for example: UCMS Portal <no-reply@managmentsystem.online>) alongside RESEND_API_KEY.',
        503,
        'EMAIL_NOT_CONFIGURED',
      );
    }

    const resend = new Resend(resendKey);
    try {
      const { error } = await resend.emails.send({
        from: emailFrom,
        to: [input.toEmail],
        subject,
        html,
        text,
      });

      if (error) {
        console.error('Resend API rejected email:', error.name, error.message);
        throw new EmailDeliveryError(
          `Resend could not deliver the verification email: ${error.message}`,
          502,
          'EMAIL_DELIVERY_FAILED',
        );
      }
      return;
    } catch (err) {
      if (err instanceof EmailDeliveryError) throw err;
      console.error('Resend SDK failure:', err instanceof Error ? err.message : err);
      throw new EmailDeliveryError(
        'Unable to reach the Resend email service. Please verify RESEND_API_KEY and EMAIL_FROM and try again.',
        502,
        'EMAIL_DELIVERY_FAILED',
      );
    }
  }

  if (sendgridKey) {
    if (!emailFrom) {
      throw new EmailDeliveryError(
        'EMAIL_FROM must be configured when using SendGrid.',
        503,
        'EMAIL_NOT_CONFIGURED',
      );
    }
    let response: globalThis.Response;
    try {
      response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sendgridKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: input.toEmail, name: input.recipientName }] }],
          from: { email: emailFrom.replace(/^.*<([^>]+)>$/, '$1').trim() },
          subject,
          content: [
            { type: 'text/plain', value: text },
            { type: 'text/html', value: html },
          ],
        }),
      });
    } catch (err) {
      console.error('SendGrid network failure:', err instanceof Error ? err.message : err);
      throw new EmailDeliveryError(
        'Unable to reach the SendGrid email service. Please try again shortly.',
        502,
        'EMAIL_DELIVERY_FAILED',
      );
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      console.error('SendGrid delivery error:', response.status, bodyText.slice(0, 300));
      throw new EmailDeliveryError(
        'Failed to deliver verification email via SendGrid. Please check sender verification and try again.',
        502,
        'EMAIL_DELIVERY_FAILED',
      );
    }
    return;
  }

  if (smtpHost) {
    const port = Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    if (!emailFrom) {
      throw new EmailDeliveryError(
        'EMAIL_FROM or SMTP_USER must be configured for SMTP email delivery.',
        503,
        'EMAIL_NOT_CONFIGURED',
      );
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    try {
      await transporter.sendMail({
        from: emailFrom,
        to: input.toEmail,
        subject,
        text,
        html,
      });
      return;
    } catch (err) {
      console.error('SMTP delivery error:', err instanceof Error ? err.message : err);
      throw new EmailDeliveryError(
        'Failed to send verification email via SMTP. Please verify SMTP settings or try again.',
        502,
        'EMAIL_DELIVERY_FAILED',
      );
    }
  }

  throw new EmailDeliveryError(
    'Real email delivery is not configured on the server. Set RESEND_API_KEY and EMAIL_FROM (or SMTP/SendGrid credentials) in your server environment variables.',
    503,
    'EMAIL_NOT_CONFIGURED',
  );
}
