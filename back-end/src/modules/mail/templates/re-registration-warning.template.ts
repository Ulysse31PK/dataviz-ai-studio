import { baseTemplate } from './base.template';

export function reRegistrationWarningTemplate(name: string): string {
  return baseTemplate(`
    <h2>Account Already Exists</h2>
    <p>Hi ${name},</p>
    <p>Someone just tried to register with your email address.</p>
    <p>If this was you, your account already exists — you can log in directly.</p>
    <p>If you forgot your password, use the password reset option on the login page.</p>
    <p>If this wasn't you, you can safely ignore this email.</p>
  `);
}
