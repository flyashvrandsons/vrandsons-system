import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { LoginLog } from '../types/erp';
import { generateId } from './format';

const LOGIN_LOGS_FALLBACK_KEY = 'vr_erp_login_logs_v1';

export interface GeoCoordsResult {
  latitude: number | null;
  longitude: number | null;
  statusLabel: string;
}

export function readLocalLoginLogs(): LoginLog[] {
  try {
    const raw = localStorage.getItem(LOGIN_LOGS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoginLog[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalLoginLogs(logs: LoginLog[]) {
  try {
    localStorage.setItem(LOGIN_LOGS_FALLBACK_KEY, JSON.stringify(logs.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
}

export function resolveLoginDisplayName(user: Pick<User, 'email' | 'user_metadata'>): string {
  const metaName = (user.user_metadata?.full_name as string | undefined)?.trim();
  if (metaName) return metaName;
  const email = (user.email || '').trim().toLowerCase();
  if (email === 'hetp82259@gmail.com') return 'Het Patel';
  if (email === 'ankurprajapati8544@gmail.com') return 'Ankur Prajapati';
  return email.split('@')[0] || 'Authorized User';
}

export function parseClientEnvironment(uaRaw?: string): {
  browser: string;
  os: string;
  deviceType: string;
  userAgent: string;
} {
  const ua = uaRaw || (typeof navigator !== 'undefined' ? navigator.userAgent : '');

  let browser = 'Unknown Browser';
  const edg = ua.match(/Edg(?:A|iOS)?\/([\d.]+)/i);
  const opr = ua.match(/(?:OPR|Opera)\/([\d.]+)/i);
  const chrome = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/i);
  const firefox = ua.match(/(?:Firefox|FxiOS)\/([\d.]+)/i);
  const safari = ua.match(/Version\/([\d.]+).*Safari/i);

  if (edg) browser = `Microsoft Edge ${edg[1].split('.')[0]}`;
  else if (opr) browser = `Opera ${opr[1].split('.')[0]}`;
  else if (chrome) browser = `Chrome ${chrome[1].split('.')[0]}`;
  else if (firefox) browser = `Firefox ${firefox[1].split('.')[0]}`;
  else if (safari) browser = `Safari ${safari[1].split('.')[0]}`;
  else if (/Safari/i.test(ua)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/Windows NT 10\.0|Windows NT 11\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android\s*([\d.]+)?/i.test(ua)) {
    const m = ua.match(/Android\s*([\d.]+)/i);
    os = m ? `Android ${m[1]}` : 'Android';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    const m = ua.match(/OS\s+([\d_]+)/i);
    os = m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let deviceType = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'Tablet';
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    deviceType = 'Mobile';
  }

  return { browser, os, deviceType, userAgent: ua };
}

export function requestBrowserCoordinates(timeoutMs = 10000): Promise<GeoCoordsResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ latitude: null, longitude: null, statusLabel: 'Unsupported' });
      return;
    }

    let settled = false;
    const guardTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ latitude: null, longitude: null, statusLabel: 'Timeout' });
      }
    }, timeoutMs + 500);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guardTimer);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          resolve({
            latitude: lat,
            longitude: lng,
            statusLabel: `${lat}, ${lng}`,
          });
        },
        (err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guardTimer);
          const label =
            err.code === 1
              ? 'Permission Denied'
              : err.code === 3
              ? 'Timeout'
              : 'Unavailable';
          resolve({ latitude: null, longitude: null, statusLabel: label });
        },
        {
          enableHighAccuracy: true,
          timeout: timeoutMs,
          maximumAge: 60000,
        }
      );
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(guardTimer);
        resolve({ latitude: null, longitude: null, statusLabel: 'Unavailable' });
      }
    }
  });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 2500): Promise<Record<string, any> | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, any>;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchClientIpAddress(): Promise<string> {
  const d1 = await fetchJsonWithTimeout('https://api.ipify.org?format=json');
  if (d1?.ip) return String(d1.ip);

  const d2 = await fetchJsonWithTimeout('https://ipwho.is/');
  if (d2?.ip && d2.success !== false) return String(d2.ip);

  const d3 = await fetchJsonWithTimeout('https://ipapi.co/json/');
  if (d3?.ip) return String(d3.ip);

  return 'Unavailable';
}

export async function recordLoginEventInDb(params: {
  user: Pick<User, 'id' | 'email' | 'user_metadata'>;
  loginMethod: string;
  coordsPromise?: Promise<GeoCoordsResult>;
}): Promise<LoginLog> {
  const env = parseClientEnvironment();
  const [ipAddress, geo] = await Promise.all([
    fetchClientIpAddress(),
    params.coordsPromise ?? requestBrowserCoordinates(),
  ]);
  const nowIso = new Date().toISOString();

  const logEntry: LoginLog = {
    id: generateId('llog'),
    userId: params.user.id || '',
    userName: resolveLoginDisplayName(params.user),
    userEmail: (params.user.email || '').trim().toLowerCase(),
    ipAddress,
    location: geo.statusLabel,
    latitude: geo.latitude,
    longitude: geo.longitude,
    city: '',
    region: '',
    country: '',
    browser: env.browser,
    os: env.os,
    deviceType: env.deviceType,
    userAgent: env.userAgent,
    loginMethod: params.loginMethod,
    loggedInAt: nowIso,
  };

  // Always cache locally too so it is available immediately
  const existingLocal = readLocalLoginLogs();
  writeLocalLoginLogs([logEntry, ...existingLocal]);

  if (isSupabaseConfigured) {
    try {
      const basePayload = {
        id: logEntry.id,
        user_id: logEntry.userId || '',
        user_name: logEntry.userName,
        user_email: logEntry.userEmail,
        ip_address: logEntry.ipAddress,
        location: logEntry.location,
        city: '',
        region: '',
        country: '',
        browser: logEntry.browser,
        os: logEntry.os,
        device_type: logEntry.deviceType,
        user_agent: logEntry.userAgent,
        login_method: logEntry.loginMethod,
        logged_in_at: logEntry.loggedInAt,
      };
      let { error } = await supabase.from('login_logs').insert({
        ...basePayload,
        latitude: logEntry.latitude,
        longitude: logEntry.longitude,
      });
      // Safe fallback if latitude/longitude columns aren't added yet (location stores "lat, lng")
      if (
        error &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          String(error.message || '').includes('latitude') ||
          String(error.message || '').includes('longitude'))
      ) {
        const retry = await supabase.from('login_logs').insert(basePayload);
        error = retry.error;
      }
      if (error) {
        console.warn('[LoginLogs] Supabase insert skipped:', error.message);
      }
    } catch (err) {
      console.warn('[LoginLogs] Supabase insert failed:', err);
    }
  }

  return logEntry;
}
