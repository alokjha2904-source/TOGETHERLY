import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

export async function sendPasswordResetOtpEmail(toEmail: string, displayName: string, otp: string): Promise<boolean> {
  if (!isSmtpConfigured()) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  await transporter.sendMail({
    from: env.smtpFrom,
    to: toEmail,
    subject: 'TOGETHERLY ❤️ Your Password Reset Code',
    text: `Hi ${displayName},\n\nYour TOGETHERLY password reset code is: ${otp}\n\nThis code expires in 15 minutes. If you didn't request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 28px; background: linear-gradient(135deg, #fff5f8, #f4eeff); border-radius: 20px; border: 1px solid #fbcfe8;">
        <h2 style="color: #881337; margin: 0 0 10px;">TOGETHERLY ❤️</h2>
        <p style="color: #4c1d3d; font-size: 15px;">Hi ${displayName},</p>
        <p style="color: #4c1d3d; font-size: 14px;">Use this 6-digit code to reset your password:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border-radius: 14px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #e11d48; border: 1px solid #fecdd3;">
          ${otp}
        </div>
        <p style="color: #831843; font-size: 12px;">Valid for 15 minutes. Distance means so little when someone means so much.</p>
      </div>
    `,
  });

  return true;
}
