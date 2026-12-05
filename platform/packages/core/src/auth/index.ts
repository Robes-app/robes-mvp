// Sign up's optional first name (design "Sign in and sign up", 18 Nov). It is saved after the code
// is verified, and only onto an account that has no name yet: signing up with an email that
// already has an account never renames her.
export function signUpFirstName(typed: string, current: string | null | undefined): string | null {
  const first = typed.trim().split(/\s+/)[0];
  if (!first || current?.trim()) return null;
  return first;
}

// Why a sign-in code was refused, from Better Auth's email-OTP error code. A code expires after
// 10 minutes and dies after 3 wrong tries; either way only a new code helps, so she is told so
// rather than to check it again (launch audit, 4 Dec). Anything else reads as a wrong code.
export type CodeRefusal = 'expired' | 'too-many' | 'wrong';
export function codeRefusal(code: string | null | undefined): CodeRefusal {
  if (code === 'OTP_EXPIRED') return 'expired';
  if (code === 'TOO_MANY_ATTEMPTS') return 'too-many';
  return 'wrong';
}

// How long "A new code is on its way." stands in for the resend link after she asks again: her
// confirmation, and a pause before a fourth send meets the server's 3-a-minute limit.
export const CODE_RESENT_MS = 30_000;
