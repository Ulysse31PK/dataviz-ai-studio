import { baseTemplate } from './base.template';

export function resetPasswordTemplate(name: string, resetLink: string): string {
  return baseTemplate(`
    <h2>Password Reset Request</h2>
    <p>Hi ${name},</p>
    <p>We received a request to reset your password. Click the button below to reset it:</p>
    <p style="text-align: center; padding: 20px;">
      <a href="${resetLink}" style="background: #0f172a; color: #fff; padding: 12px 24px; border-radius: 4px; text-decoration: none; font-weight: bold;">Reset my password</a>
    </p>
    <p>This link will expire in 1 hour.</p>
    <p>If you didn't request a password reset, please ignore this email.</p>
  `);
}
