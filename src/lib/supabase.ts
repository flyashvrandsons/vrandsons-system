import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://fvwhtzxqsnkvlskewwfo.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2d2h0enhxc25rdmxza2V3d2ZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NjI5MTksImV4cCI6MjExMTQzODkxOX0.LRrbsTQ0XRBBciibPmNF1DcgDEeR9_FiwchLumC7wXs';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_URL !== 'https://your-project.supabase.co'
    ? import.meta.env.VITE_SUPABASE_URL
    : '') || DEFAULT_SUPABASE_URL;

const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl !== 'https://your-project.supabase.co'
);

const STAY_LOGGED_IN_KEY = 'ankur_erp_stay_logged_in';
export const OTP_VERIFIED_UID_KEY = 'ankur_erp_auth_otp_uid';

export function getStayLoggedInPreference(): boolean {
  try {
    const val = window.localStorage.getItem(STAY_LOGGED_IN_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setStayLoggedInPreference(stay: boolean): void {
  try {
    window.localStorage.setItem(STAY_LOGGED_IN_KEY, stay ? 'true' : 'false');
    const target = stay ? window.localStorage : window.sessionStorage;
    const other = stay ? window.sessionStorage : window.localStorage;
    for (let i = other.length - 1; i >= 0; i--) {
      const k = other.key(i);
      if (k && (k.startsWith('sb-') || k.startsWith('ankur_erp_auth_'))) {
        const v = other.getItem(k);
        if (v !== null) target.setItem(k, v);
        other.removeItem(k);
      }
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getAuthStorage(): Storage {
  return getStayLoggedInPreference() ? window.localStorage : window.sessionStorage;
}

export function clearAllAuthStorageFlags(): void {
  try {
    window.localStorage.removeItem(OTP_VERIFIED_UID_KEY);
    window.sessionStorage.removeItem(OTP_VERIFIED_UID_KEY);
    window.sessionStorage.removeItem('ankur_erp_otp_pending');
  } catch {
    // Ignore
  }
}

const authStorageAdapter = {
  getItem: (key: string): string | null => {
    try {
      return getAuthStorage().getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      const active = getAuthStorage();
      const inactive = active === window.localStorage ? window.sessionStorage : window.localStorage;
      active.setItem(key, value);
      inactive.removeItem(key);
    } catch {
      // Ignore
    }
  },
  removeItem: (key: string): void => {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: authStorageAdapter,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
