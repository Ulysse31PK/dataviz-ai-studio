import { baseTemplate } from './base.template';

export function welcomeTemplate(name: string): string {
  return baseTemplate(`
    <h2>Welcome, ${name}!</h2>
    <p>Thank you for creating an account. We're excited to have you on board.</p>
    <p>You can now log in and start using the application.</p>
    <p>If you have any questions, don't hesitate to reach out to our support team.</p>
  `);
}
