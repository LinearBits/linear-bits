export type AuthTab = 'login' | 'signup' | 'forgot';
export type LoginMethod = 'password' | 'phone';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,29}$/i;
export const PHONE_RE = /^\+[1-9]\d{7,14}$/;
export const OTP_RE = /^\d{4,10}$/;
export const MOBILE_BREAKPOINT = 640;
export const POPOVER_GAP = 8;
export const VIEWPORT_MARGIN = 16;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function isValidUsername(value: string): boolean {
  return USERNAME_RE.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  return PHONE_RE.test(value.trim());
}

export function isValidOtp(value: string): boolean {
  return OTP_RE.test(value.trim());
}
