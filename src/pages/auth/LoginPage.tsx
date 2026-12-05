import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const LoginPage: React.FC = () => {
  const {
    pendingOtp,
    stayLoggedIn,
    setStayLoggedIn,
    checkAuthorizedEmail,
    loginWithPasswordAndOtp,
    verifyEmailOtp,
    resendOtp,
    cancelPendingOtp,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const handleEmailContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await checkAuthorizedEmail(email);
      if (!res.ok) {
        setEmailVerified(false);
        setErrorMsg(res.error || 'This Email ID is not authorized.');
        return;
      }
      setEmail(email.trim().toLowerCase());
      setPassword('');
      setEmailVerified(true);
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await loginWithPasswordAndOtp(email, password, stayLoggedIn);
      if (!res.ok) {
        setErrorMsg(res.error || 'Incorrect Password.');
        return;
      }
      setOtpCode('');
      setCooldown(45);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await verifyEmailOtp(otpCode);
      if (!res.ok) {
        setErrorMsg(res.error || 'Invalid or expired OTP.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await resendOtp();
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not resend OTP.');
      } else {
        setCooldown(45);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangeEmail = () => {
    setErrorMsg(null);
    setPassword('');
    setEmailVerified(false);
  };

  const handleBackFromOtp = async () => {
    setErrorMsg(null);
    setOtpCode('');
    await cancelPendingOtp();
  };

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Company Logo Above Popup */}
        <div className="flex justify-center mb-5">
          <img
            src="/logo.png"
            alt="Flyash Bricks"
            className="h-16 sm:h-20 w-auto object-contain"
          />
        </div>

        {/* Popup Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_20px_50px_rgba(0,37,79,0.09)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#00254f] to-[#fe7702]" />

          {pendingOtp ? (
            /* STEP 3: OTP VERIFICATION */
            <form onSubmit={handleVerifyOtpSubmit} className="p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleBackFromOtp}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#00254f]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <span className="text-xs font-semibold text-slate-500 truncate max-w-[200px]">
                  {pendingOtp.email}
                </span>
              </div>

              <h2 className="text-xl font-extrabold text-[#00254f]">Verify OTP</h2>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Enter OTP *
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    required
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="6-digit OTP"
                    className="w-full pl-10 pr-4 py-2.5 text-base font-bold tracking-[0.28em] text-center border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-[#00254f]/10 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={stayLoggedIn}
                  onChange={(e) => setStayLoggedIn(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#00254f] focus:ring-[#00254f]"
                />
                <span className="text-xs font-semibold text-slate-700">Stay logged in</span>
              </label>

              <button
                type="submit"
                disabled={busy || otpCode.length < 6}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-[#fe7702]" />
                {busy ? 'Verifying...' : 'Verify & Login'}
              </button>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={cooldown > 0 || busy}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00254f] hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          ) : emailVerified ? (
            /* STEP 2: PASSWORD INPUT (SHOWN ONLY AFTER EMAIL CHECK PASSES) */
            <form onSubmit={handlePasswordSubmit} className="p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-[#00254f] shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">{email}</span>
                </div>
                <button
                  type="button"
                  onClick={handleChangeEmail}
                  disabled={busy}
                  className="text-xs font-semibold text-[#fe7702] hover:underline shrink-0"
                >
                  Change
                </button>
              </div>

              <h2 className="text-xl font-extrabold text-[#00254f]">Sign In</h2>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-[#00254f]/10 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={stayLoggedIn}
                  onChange={(e) => setStayLoggedIn(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#00254f] focus:ring-[#00254f]"
                />
                <span className="text-xs font-semibold text-slate-700">Stay logged in</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>{busy ? 'Sending OTP...' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4 text-[#fe7702]" />
              </button>
            </form>
          ) : (
            /* STEP 1: EMAIL ID ONLY */
            <form onSubmit={handleEmailContinue} className="p-6 sm:p-8 space-y-5">
              <h2 className="text-xl font-extrabold text-[#00254f]">Sign In</h2>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email ID *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your Email ID"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-[#00254f]/10 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>{busy ? 'Checking...' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4 text-[#fe7702]" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
