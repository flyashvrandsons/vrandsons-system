import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  clearAllAuthStorageFlags,
  getAuthStorage,
  getStayLoggedInPreference,
  OTP_VERIFIED_UID_KEY,
  setStayLoggedInPreference,
  supabase,
} from '../lib/supabase';
import { isAuthorizedLoginEmail } from '../config/allowedUsers';
import { recordLoginEventInDb, requestBrowserCoordinates } from '../utils/loginTracker';

export type AuthFlow = 'signin' | 'signup' | 'recovery';
export type SupabaseOtpType = 'email' | 'signup' | 'recovery';

export interface PendingOtpState {
  email: string;
  flow: AuthFlow;
  otpType: SupabaseOtpType;
  stayLoggedIn: boolean;
  fullName?: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  info?: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  pendingOtp: PendingOtpState | null;
  stayLoggedIn: boolean;
  setStayLoggedIn: (stay: boolean) => void;
  checkAuthorizedEmail: (email: string) => Promise<AuthActionResult>;
  loginWithPasswordAndOtp: (
    email: string,
    password: string,
    stayLoggedIn: boolean
  ) => Promise<AuthActionResult>;
  signUpWithEmailPassword: (
    fullName: string,
    email: string,
    password: string,
    stayLoggedIn: boolean
  ) => Promise<AuthActionResult>;
  sendRecoveryOtp: (email: string) => Promise<AuthActionResult>;
  verifyEmailOtp: (token: string, newPassword?: string) => Promise<AuthActionResult>;
  resendOtp: () => Promise<AuthActionResult>;
  cancelPendingOtp: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : (err as { message?: string })?.message || String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect Email ID or Password. Please check and try again.';
  }
  if (lower.includes('rate limit') || lower.includes('only request this after')) {
    return `${raw} (Wait a moment before requesting another OTP email.)`;
  }
  if (lower.includes('token has expired') || lower.includes('otp_expired')) {
    return 'OTP has expired or is invalid. Please click "Resend OTP" to get a fresh code.';
  }
  if (lower.includes('user already registered')) {
    return 'This Email ID is already registered. Switch to Sign In and verify with your password & OTP.';
  }
  return raw;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [otpVerified, setOtpVerified] = useState(false);
  const [pendingOtp, setPendingOtp] = useState<PendingOtpState | null>(null);
  const [stayLoggedIn, setStayLoggedInState] = useState<boolean>(() => getStayLoggedInPreference());

  const syncVerifiedFlag = useCallback((nextSession: Session | null) => {
    if (!nextSession?.user?.id) {
      setOtpVerified(false);
      return;
    }

    // Handle email confirmation / magic-link callback return if user clicked email link instead of typing OTP
    const hashOrQuery = `${window.location.hash}${window.location.search}`;
    const hasEmailCallback =
      hashOrQuery.includes('access_token=') ||
      hashOrQuery.includes('type=magiclink') ||
      hashOrQuery.includes('type=signup') ||
      hashOrQuery.includes('code=');
    const pendingEmail = window.sessionStorage.getItem('ankur_erp_otp_pending');

    if (
      hasEmailCallback &&
      pendingEmail &&
      nextSession.user.email?.toLowerCase() === pendingEmail.toLowerCase()
    ) {
      getAuthStorage().setItem(OTP_VERIFIED_UID_KEY, nextSession.user.id);
      window.sessionStorage.removeItem('ankur_erp_otp_pending');
      setPendingOtp(null);
      setOtpVerified(true);
      void recordLoginEventInDb({ user: nextSession.user, loginMethod: 'Email Link' });
      if (window.location.hash || window.location.search.includes('code=')) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      return;
    }

    const storedUid =
      window.localStorage.getItem(OTP_VERIFIED_UID_KEY) ||
      window.sessionStorage.getItem(OTP_VERIFIED_UID_KEY);
    setOtpVerified(Boolean(storedUid && storedUid === nextSession.user.id));
  }, []);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session ?? null);
        setUser(data.session?.user ?? null);
        syncVerifiedFlag(data.session ?? null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        clearAllAuthStorageFlags();
        setSession(null);
        setUser(null);
        setOtpVerified(false);
        setPendingOtp(null);
        return;
      }

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      syncVerifiedFlag(nextSession ?? null);
    });

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === OTP_VERIFIED_UID_KEY && !e.newValue) {
        setOtpVerified(false);
        setSession(null);
        setUser(null);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncVerifiedFlag]);

  const setStayLoggedIn = useCallback((stay: boolean) => {
    setStayLoggedInState(stay);
    setStayLoggedInPreference(stay);
  }, []);

  const checkAuthorizedEmail = useCallback(async (emailRaw: string): Promise<AuthActionResult> => {
    const email = emailRaw.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Please enter a valid Email ID.' };
    }
    if (!isAuthorizedLoginEmail(email)) {
      return { ok: false, error: 'This Email ID is not authorized for access.' };
    }
    return { ok: true };
  }, []);

  const loginWithPasswordAndOtp = useCallback(
    async (emailRaw: string, password: string, stay: boolean): Promise<AuthActionResult> => {
      const email = emailRaw.trim().toLowerCase();
      if (!email || !password) {
        return { ok: false, error: 'Please enter both Email ID and Password.' };
      }
      if (!isAuthorizedLoginEmail(email)) {
        return { ok: false, error: 'This Email ID is not authorized for access.' };
      }

      // Clear any previous OTP-verified flag so Step 2 cannot be bypassed by refreshing
      clearAllAuthStorageFlags();
      setOtpVerified(false);
      setStayLoggedInState(stay);
      setStayLoggedInPreference(stay);

      // Supabase requires >= 6 chars server-side; deterministically map shorter PINs so exact check still happens on server
      const authPassword = password.length < 6 ? `${password}#krp` : password;

      const { error: pwErr } = await supabase.auth.signInWithPassword({
        email,
        password: authPassword,
      });
      if (pwErr) {
        if (pwErr.message.toLowerCase().includes('email not confirmed')) {
          const { error: resendErr } = await supabase.auth.resend({
            type: 'signup',
            email,
          });
          if (resendErr) {
            const msg = resendErr.message.toLowerCase();
            if (!msg.includes('only request this after') && !msg.includes('rate limit')) {
              return { ok: false, error: formatAuthError(resendErr) };
            }
          }
          window.sessionStorage.setItem('ankur_erp_otp_pending', email);
          setPendingOtp({
            email,
            flow: 'signup',
            otpType: 'signup',
            stayLoggedIn: stay,
          });
          return {
            ok: true,
            info: `Verification OTP sent to ${email}.`,
          };
        }
        return { ok: false, error: formatAuthError(pwErr) };
      }

      // Password verified -> now send 6-digit Email OTP as mandatory second step
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: window.location.origin,
        },
      });

      if (otpErr) {
        // Keep user out until OTP succeeds
        await supabase.auth.signOut();
        return { ok: false, error: formatAuthError(otpErr) };
      }

      window.sessionStorage.setItem('ankur_erp_otp_pending', email);
      setPendingOtp({
        email,
        flow: 'signin',
        otpType: 'email',
        stayLoggedIn: stay,
      });

      return {
        ok: true,
        info: `Password verified! OTP sent to ${email}.`,
      };
    },
    []
  );

  const signUpWithEmailPassword = useCallback(
    async (
      fullName: string,
      emailRaw: string,
      password: string,
      stay: boolean
    ): Promise<AuthActionResult> => {
      const email = emailRaw.trim().toLowerCase();
      if (!email || !password) {
        return { ok: false, error: 'Please fill in Email ID and Password.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters long.' };
      }

      clearAllAuthStorageFlags();
      setOtpVerified(false);
      setStayLoggedInState(stay);
      setStayLoggedInPreference(stay);

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: fullName.trim() || 'Admin',
          },
        },
      });

      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }

      // If Supabase has email auto-confirm ON, send Email OTP immediately so OTP step is still enforced
      if (data.session) {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        });
        if (otpErr) {
          await supabase.auth.signOut();
          return { ok: false, error: formatAuthError(otpErr) };
        }
        window.sessionStorage.setItem('ankur_erp_otp_pending', email);
        setPendingOtp({
          email,
          flow: 'signup',
          otpType: 'email',
          stayLoggedIn: stay,
          fullName: fullName.trim(),
        });
        return { ok: true, info: `Account created! OTP sent to ${email}.` };
      }

      window.sessionStorage.setItem('ankur_erp_otp_pending', email);
      setPendingOtp({
        email,
        flow: 'signup',
        otpType: 'signup',
        stayLoggedIn: stay,
        fullName: fullName.trim(),
      });
      return {
        ok: true,
        info: `Account created! Verification OTP sent to ${email}.`,
      };
    },
    []
  );

  const sendRecoveryOtp = useCallback(async (emailRaw: string): Promise<AuthActionResult> => {
    const email = emailRaw.trim().toLowerCase();
    if (!email) {
      return { ok: false, error: 'Please enter your registered Email ID.' };
    }

    clearAllAuthStorageFlags();
    setOtpVerified(false);

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) {
      return { ok: false, error: formatAuthError(error) };
    }

    window.sessionStorage.setItem('ankur_erp_otp_pending', email);
    setPendingOtp({
      email,
      flow: 'recovery',
      otpType: 'recovery',
      stayLoggedIn: getStayLoggedInPreference(),
    });
    return { ok: true, info: `Password reset OTP sent to ${email}.` };
  }, []);

  const verifyEmailOtp = useCallback(
    async (tokenRaw: string, newPassword?: string): Promise<AuthActionResult> => {
      if (!pendingOtp) {
        return { ok: false, error: 'Session expired. Please enter your credentials again.' };
      }
      const token = tokenRaw.trim().replace(/\s+/g, '');
      if (token.length < 6) {
        return { ok: false, error: 'Please enter the OTP code sent to your email.' };
      }

      if (pendingOtp.flow === 'recovery') {
        if (!newPassword || newPassword.length < 6) {
          return { ok: false, error: 'Please enter a new password (minimum 6 characters).' };
        }
      }

      // Request browser geolocation permission directly from user submit click gesture
      const coordsPromise = requestBrowserCoordinates();

      const { data, error } = await supabase.auth.verifyOtp({
        email: pendingOtp.email,
        token,
        type: pendingOtp.otpType,
      });

      if (error || !data.session?.user?.id) {
        return { ok: false, error: formatAuthError(error || 'OTP verification failed.') };
      }

      if (pendingOtp.flow === 'recovery' && newPassword) {
        const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
        if (updErr) {
          return { ok: false, error: formatAuthError(updErr) };
        }
      }

      setStayLoggedInPreference(pendingOtp.stayLoggedIn);
      getAuthStorage().setItem(OTP_VERIFIED_UID_KEY, data.session.user.id);
      window.sessionStorage.removeItem('ankur_erp_otp_pending');
      setSession(data.session);
      setUser(data.session.user);
      setOtpVerified(true);
      void recordLoginEventInDb({
        user: data.session.user,
        loginMethod: pendingOtp.flow === 'recovery' ? 'Password Reset + OTP' : 'Password + OTP',
        coordsPromise,
      });
      setPendingOtp(null);

      return { ok: true };
    },
    [pendingOtp]
  );

  const resendOtp = useCallback(async (): Promise<AuthActionResult> => {
    if (!pendingOtp) {
      return { ok: false, error: 'Nothing to resend. Please sign in again.' };
    }
    if (pendingOtp.otpType === 'signup') {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingOtp.email,
      });
      if (error) return { ok: false, error: formatAuthError(error) };
    } else if (pendingOtp.otpType === 'recovery') {
      const { error } = await supabase.auth.resetPasswordForEmail(pendingOtp.email, {
        redirectTo: window.location.origin,
      });
      if (error) return { ok: false, error: formatAuthError(error) };
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email: pendingOtp.email,
        options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
      });
      if (error) return { ok: false, error: formatAuthError(error) };
    }
    return { ok: true, info: `A new OTP has been sent to ${pendingOtp.email}.` };
  }, [pendingOtp]);

  const cancelPendingOtp = useCallback(async () => {
    clearAllAuthStorageFlags();
    setPendingOtp(null);
    setOtpVerified(false);
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
  }, []);

  const logout = useCallback(async () => {
    clearAllAuthStorageFlags();
    setPendingOtp(null);
    setOtpVerified(false);
    setSession(null);
    setUser(null);
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
  }, []);

  const isAuthenticated = Boolean(session?.user && otpVerified);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isAuthenticated,
        pendingOtp,
        stayLoggedIn,
        setStayLoggedIn,
        checkAuthorizedEmail,
        loginWithPasswordAndOtp,
        signUpWithEmailPassword,
        sendRecoveryOtp,
        verifyEmailOtp,
        resendOtp,
        cancelPendingOtp,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
