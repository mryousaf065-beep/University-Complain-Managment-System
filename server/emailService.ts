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

function cleanEnvValue(value: string | undefined, envVarPrefix?: string): string {
  let trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (envVarPrefix && trimmed.toUpperCase().startsWith(`${envVarPrefix.toUpperCase()}=`)) {
    trimmed = trimmed.slice(envVarPrefix.length + 1).trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      trimmed = trimmed.slice(1, -1).trim();
    }
  }
  if (!trimmed || trimmed.startsWith('MY_')) return '';
  return trimmed;
}

function normalizeResendKey(raw: string | undefined): string {
  let key = cleanEnvValue(raw, 'RESEND_API_KEY');
  if (/^bearer\s+/i.test(key)) {
    key = key.replace(/^bearer\s+/i, '').trim();
  }
  return key;
}

function isUsableResendKey(key: string): boolean {
  if (!key) return false;
  if (!key.startsWith('re_') || key.length < 10) return false;
  if (/your[_-]?actual[_-]?key|placeholder|replace[_-]?me|re_xxx|example/i.test(key)) {
    return false;
  }
  return true;
}

function isValidSenderFormat(emailFrom: string): boolean {
  if (!emailFrom) return false;
  const match = emailFrom.match(/<([^<>]+)>/)?.[1] || emailFrom;
  return /^[^\s@]+@(?:[^\s@.]{1,}\.)+[^\s@.]{2,}$/.test(match.trim());
}

export function getEmailConfigurationStatus(): {
  configured: boolean;
  provider: 'resend' | 'sendgrid' | 'smtp' | 'none';
  hasEmailFrom: boolean;
  resendKeyFormatValid: boolean;
} {
  const resendKey = normalizeResendKey(process.env.RESEND_API_KEY);
  const sendgridKey = cleanEnvValue(process.env.SENDGRID_API_KEY, 'SENDGRID_API_KEY');
  const smtpHost = cleanEnvValue(process.env.SMTP_HOST, 'SMTP_HOST');
  const smtpUser = cleanEnvValue(process.env.SMTP_USER, 'SMTP_USER');
  const smtpPass = cleanEnvValue(process.env.SMTP_PASS, 'SMTP_PASS');
  const emailFrom = cleanEnvValue(process.env.EMAIL_FROM, 'EMAIL_FROM');

  if (resendKey) {
    const keyValid = isUsableResendKey(resendKey);
    const fromValid = isValidSenderFormat(emailFrom);
    return {
      configured: keyValid && fromValid,
      provider: 'resend',
      hasEmailFrom: fromValid,
      resendKeyFormatValid: keyValid,
    };
  }
  if (sendgridKey) {
    const fromValid = isValidSenderFormat(emailFrom);
    return {
      configured: fromValid,
      provider: 'sendgrid',
      hasEmailFrom: fromValid,
      resendKeyFormatValid: false,
    };
  }
  if (smtpHost) {
    const fromValid = isValidSenderFormat(emailFrom || smtpUser);
    return {
      configured: Boolean(fromValid && (smtpUser ? smtpPass !== undefined : true)),
      provider: 'smtp',
      hasEmailFrom: fromValid,
      resendKeyFormatValid: false,
    };
  }
  return {
    configured: false,
    provider: 'none',
    hasEmailFrom: isValidSenderFormat(emailFrom),
    resendKeyFormatValid: false,
  };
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
  const resendKey = normalizeResendKey(process.env.RESEND_API_KEY);
  const sendgridKey = cleanEnvValue(process.env.SENDGRID_API_KEY, 'SENDGRID_API_KEY');
  const smtpHost = cleanEnvValue(process.env.SMTP_HOST, 'SMTP_HOST');
  const smtpUser = cleanEnvValue(process.env.SMTP_USER, 'SMTP_USER');
  const smtpPass = cleanEnvValue(process.env.SMTP_PASS, 'SMTP_PASS');
  const explicitEmailFrom = cleanEnvValue(process.env.EMAIL_FROM, 'EMAIL_FROM');
  const emailFrom = explicitEmailFrom || smtpUser;

  const { subject, html, text } = buildOtpEmailContent(input.recipientName, input.otp);

  if (resendKey) {
    if (!isUsableResendKey(resendKey)) {
      throw new EmailDeliveryError(
        'RESEND_API_KEY is invalid or still set to a placeholder value. Set your real active Resend API key (starts with re_) in your server environment variables and redeploy.',
        503,
        'RESEND_INVALID_API_KEY',
      );
    }

    if (!explicitEmailFrom || !isValidSenderFormat(explicitEmailFrom)) {
      throw new EmailDeliveryError(
        'EMAIL_FROM is missing or invalid. Set EMAIL_FROM to an address on your verified Resend domain (for example: UCMS Portal <no-reply@managmentsystem.online>) and redeploy.',
        503,
        'EMAIL_NOT_CONFIGURED',
      );
    }

    const resend = new Resend(resendKey);
    try {
      const { error } = await resend.emails.send({
        from: explicitEmailFrom,
        to: [input.toEmail],
        subject,
        html,
        text,
      });

      if (error) {
        const errorName = String(error.name || '').toLowerCase();
        const errorMsg = String(error.message || 'Unknown Resend error');
        const lowerMsg = errorMsg.toLowerCase();
        console.error('Resend API rejected email:', error.name, errorMsg);

        if (
          errorName.includes('invalid_api_key') ||
          errorName.includes('missing_api_key') ||
          lowerMsg.includes('api key is invalid') ||
          lowerMsg.includes('invalid api key') ||
          lowerMsg.includes('unauthorized')
        ) {
          throw new EmailDeliveryError(
            'Resend rejected the server RESEND_API_KEY (API key is invalid). Update RESEND_API_KEY in your hosting environment variables with an active key from Resend and redeploy.',
            502,
            'RESEND_INVALID_API_KEY',
          );
        }

        if (
          lowerMsg.includes('not verified') ||
          lowerMsg.includes('testing emails') ||
          lowerMsg.includes('domain') ||
          lowerMsg.includes('sender')
        ) {
          throw new EmailDeliveryError(
            `Resend rejected the EMAIL_FROM sender address: ${errorMsg}. Verify your domain in Resend Dashboard -> Domains and use an address on that verified domain.`,
            502,
            'RESEND_SENDER_NOT_VERIFIED',
          );
        }

        if (errorName.includes('rate_limit') || lowerMsg.includes('rate limit')) {
          throw new EmailDeliveryError(
            'Resend rate limit reached temporarily. Please wait a moment and try again.',
            429,
            'RESEND_RATE_LIMITED',
          );
        }

        throw new EmailDeliveryError(
          `Resend could not deliver the verification email (${error.name || 'delivery_error'}): ${errorMsg}`,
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
    if (!explicitEmailFrom || !isValidSenderFormat(explicitEmailFrom)) {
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
