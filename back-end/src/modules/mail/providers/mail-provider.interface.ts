export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

export interface MailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface IMailProvider {
  sendMail(options: SendMailOptions): Promise<MailResult>;
}
