import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Globe,
  Laptop,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  UserCheck,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Column, DataTable } from '../../components/ui/DataTable';
import { LoginLog } from '../../types/erp';
import { formatDate } from '../../utils/format';

function formatLoginDateTime(iso: string): { date: string; time: string } {
  if (!iso) return { date: '-', time: '-' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: formatDate(iso.slice(0, 10)), time: '-' };
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const time = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return { date: `${dd}/${mm}/${yyyy}`, time };
}

function getLogCoords(log: LoginLog): { lat: number; lng: number } | null {
  if (
    log.latitude !== undefined &&
    log.latitude !== null &&
    log.longitude !== undefined &&
    log.longitude !== null &&
    !Number.isNaN(Number(log.latitude)) &&
    !Number.isNaN(Number(log.longitude))
  ) {
    return { lat: Number(log.latitude), lng: Number(log.longitude) };
  }
  const m = String(log.location || '').match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (m) {
    return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

export const LoginLogsPage: React.FC = () => {
  const { state, refreshFromDatabase } = useERP();

  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [deviceFilter, setDeviceFilter] = useState<string>('ALL');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void refreshFromDatabase(false);
  }, [refreshFromDatabase]);

  const logs = state.loginLogs || [];

  const uniqueUsers = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      if (l.userEmail) {
        map.set(l.userEmail, l.userName || l.userEmail);
      }
    }
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (userFilter !== 'ALL' && l.userEmail.toLowerCase() !== userFilter.toLowerCase()) {
        return false;
      }
      if (deviceFilter !== 'ALL' && l.deviceType !== deviceFilter) {
        return false;
      }
      return true;
    });
  }, [logs, userFilter, deviceFilter]);

  const stats = useMemo(() => {
    const uniqueIps = new Set(logs.map((l) => l.ipAddress).filter((ip) => ip && ip !== 'Unavailable')).size;
    const uniqueEmails = new Set(logs.map((l) => l.userEmail.toLowerCase()).filter(Boolean)).size;
    const latest = logs[0] || null;
    return {
      total: logs.length,
      uniqueUsers: uniqueEmails,
      uniqueIps,
      latest,
    };
  }, [logs]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromDatabase(true);
    } finally {
      setRefreshing(false);
    }
  };

  const columns: Column<LoginLog>[] = [
    {
      key: 'user',
      header: 'User (Kon)',
      sortValue: (r) => r.userName || r.userEmail,
      exportValue: (r) => `${r.userName} (${r.userEmail})`,
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#00254f] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {(r.userName || r.userEmail || 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">{r.userName || 'Authorized User'}</p>
            <p className="text-[11px] text-slate-500 truncate">{r.userEmail}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Login Date & Time (Kab)',
      sortValue: (r) => r.loggedInAt,
      exportValue: (r) => {
        const dt = formatLoginDateTime(r.loggedInAt);
        return `${dt.date} ${dt.time}`;
      },
      render: (r) => {
        const dt = formatLoginDateTime(r.loggedInAt);
        return (
          <div className="text-xs">
            <p className="font-semibold text-slate-900">{dt.date}</p>
            <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {dt.time}
            </p>
          </div>
        );
      },
    },
    {
      key: 'coords',
      header: 'Latitude & Longitude',
      sortValue: (r) => {
        const c = getLogCoords(r);
        return c ? `${c.lat},${c.lng}` : r.location || '';
      },
      exportValue: (r) => {
        const c = getLogCoords(r);
        if (c) return `Lat: ${c.lat.toFixed(6)}, Lng: ${c.lng.toFixed(6)}`;
        return r.location === 'Permission Denied' ? 'Permission Denied' : 'Not shared';
      },
      render: (r) => {
        const coords = getLogCoords(r);
        if (!coords) {
          const denied = r.location === 'Permission Denied' || r.location === 'Timeout' || r.location === 'Unsupported';
          return (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <MapPin className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              {denied ? r.location : 'Not shared'}
            </span>
          );
        }
        const mapsUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;
        return (
          <div className="text-xs space-y-0.5">
            <div className="font-mono text-[11px] font-semibold text-slate-800">
              <span>Lat: {coords.lat.toFixed(6)}</span>
              <span className="mx-1.5 text-slate-300">|</span>
              <span>Lng: {coords.lng.toFixed(6)}</span>
            </div>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
            >
              <MapPin className="w-3 h-3 text-[#fe7702]" />
              Open Map
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        );
      },
    },
    {
      key: 'ip',
      header: 'IP Address',
      sortValue: (r) => r.ipAddress,
      exportValue: (r) => r.ipAddress || 'Unavailable',
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono text-xs font-semibold">
          <Globe className="w-3 h-3 text-blue-600" />
          {r.ipAddress || 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'browser',
      header: 'Browser & Device',
      sortValue: (r) => `${r.browser} ${r.os}`,
      exportValue: (r) => `${r.browser} | ${r.os} | ${r.deviceType}`,
      render: (r) => {
        const Icon =
          r.deviceType === 'Mobile'
            ? Smartphone
            : r.deviceType === 'Tablet'
            ? Tablet
            : Monitor;
        return (
          <div className="flex items-start gap-2 text-xs" title={r.userAgent}>
            <Icon className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">{r.browser || 'Unknown Browser'}</p>
              <p className="text-[11px] text-slate-500">
                {r.os || 'Unknown OS'} &middot; {r.deviceType || 'Desktop'}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'method',
      header: 'Login Method',
      sortValue: (r) => r.loginMethod,
      exportValue: (r) => r.loginMethod,
      render: (r) => (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          {r.loginMethod || 'Password + OTP'}
        </span>
      ),
    },
  ];

  const latestDt = stats.latest ? formatLoginDateTime(stats.latest.loggedInAt) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#00254f] text-white shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Login Logs</h1>
            <p className="text-sm text-slate-500">
              Complete security audit trail of every portal sign-in: user, date &amp; time, GPS coordinates, IP address &amp; browser.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Logins</p>
            <ShieldCheck className="w-4 h-4 text-[#00254f]" />
          </div>
          <p className="text-2xl font-bold text-[#00254f] mt-1">{stats.total}</p>
          <p className="text-xs text-slate-400 mt-0.5">Recorded sign-in sessions</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Accounts</p>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.uniqueUsers}</p>
          <p className="text-xs text-slate-400 mt-0.5">Distinct emails signed in</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Unique IPs</p>
            <Globe className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-blue-700 mt-1">{stats.uniqueIps}</p>
          <p className="text-xs text-slate-400 mt-0.5">Distinct network IP addresses</p>
        </div>

        <div className="bg-[#00254f] text-white rounded-2xl p-4 border-b-4 border-[#fe7702]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Last Sign-In</p>
            <Laptop className="w-4 h-4 text-[#fe7702]" />
          </div>
          <p className="text-base font-bold mt-1 truncate">
            {stats.latest ? stats.latest.userName : 'No logins recorded yet'}
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5 truncate">
            {stats.latest && latestDt
              ? `${latestDt.date} ${latestDt.time} • ${stats.latest.browser}`
              : 'Will record automatically on next login'}
          </p>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <DataTable
          data={filteredLogs}
          columns={columns}
          keyField={(r) => r.id}
          dateAccessor={(r) => r.loggedInAt.slice(0, 10)}
          searchPlaceholder="Search user, email, coordinates, IP address, browser..."
          searchFilter={(r, q) => {
            const term = q.toLowerCase();
            return (
              r.userName.toLowerCase().includes(term) ||
              r.userEmail.toLowerCase().includes(term) ||
              r.ipAddress.toLowerCase().includes(term) ||
              r.location.toLowerCase().includes(term) ||
              r.browser.toLowerCase().includes(term) ||
              r.os.toLowerCase().includes(term)
            );
          }}
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="ALL">All Users</option>
                {uniqueUsers.map((u) => (
                  <option key={u.email} value={u.email}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
              <select
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="ALL">All Devices</option>
                <option value="Desktop">Desktop</option>
                <option value="Mobile">Mobile</option>
                <option value="Tablet">Tablet</option>
              </select>
            </div>
          }
          exportFilename="login_logs"
          emptyMessage="No login logs recorded yet. Sign in logs will appear here automatically."
        />
      </div>
    </div>
  );
};
