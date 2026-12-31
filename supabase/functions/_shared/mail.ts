// Gmail over SMTP, shared by send-emails and auth-email. Never log an address or a raw error.

export type Transport = { sendMail(mail: object): Promise<unknown> };
export type CreateTransport = (options: object) => Transport;

// Port 465: hosted functions block 25 and 587.
export const gmail = (createTransport: CreateTransport, user: string, pass: string): Transport =>
  createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

/** Fixed words and numbers from a mail error, never its message (it can quote the address). */
export function codeOf(e: unknown): string {
  const { code, responseCode } = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  return [
    'send_failed',
    typeof code === 'string' && /^[A-Z]{1,20}$/.test(code) ? code : '',
    typeof responseCode === 'number' ? responseCode : '',
  ].filter(Boolean).join(' ');
}
