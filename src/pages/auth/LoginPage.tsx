import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Factory,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type LoginTab = 'signin' | 'signup' | 'forgot';

export const LoginPage: React.FC = () => {
  const {
    pendingOtp,
    stayLoggedIn,
    setStayLoggedIn,
    loginWithPasswordAndOtp,
    signUpWithEmailPassword,
    sendRecoveryOtp,
    verifyEmailOtp,
    resendOtp,
    cancelPendingOtp,
  } = useAuth();

  const [tab, setTab] = useState<LoginTab>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [showOtpHelp, setShowOtpHelp] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const switchTab = (next: LoginTab) => {
    setTab(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await loginWithPasswordAndOtp(email, password, stayLoggedIn);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not sign in.');
      } else {
        setOtpCode('');
        setCooldown(45);
        setInfoMsg(res.info || `OTP sent to ${email}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await signUpWithEmailPassword(fullName, email, password, stayLoggedIn);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not create account.');
      } else {
        setOtpCode('');
        setCooldown(45);
        setInfoMsg(res.info || `Verification OTP sent to ${email}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await sendRecoveryOtp(email);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not send reset OTP.');
      } else {
        setOtpCode('');
        setNewPassword('');
        setConfirmNewPassword('');
        setCooldown(45);
        setInfoMsg(res.info || `Reset OTP sent to ${email}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (pendingOtp?.flow === 'recovery') {
      if (newPassword.length < 6) {
        setErrorMsg('New password must be at least 6 characters.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setErrorMsg('New password and Confirm password do not match.');
        return;
      }
    }
    setBusy(true);
    try {
      const res = await verifyEmailOtp(
        otpCode,
        pendingOtp?.flow === 'recovery' ? newPassword : undefined
      );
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
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await resendOtp();
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not resend OTP.');
      } else {
        setCooldown(45);
        setInfoMsg(res.info || 'Fresh OTP sent to your email.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBackFromOtp = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setOtpCode('');
    await cancelPendingOtp();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#001a38] via-[#00254f] to-[#0a3668] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg mb-3">
            <Factory className="w-7 h-7 text-[#fe7702]" />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Flyash Bricks <span className="text-[#fe7702]">ERP</span>
          </h1>
          <p className="text-xs text-blue-100/80 mt-1">
            Secure Admin Access • Email, Password & OTP Verification
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden">
          {pendingOtp ? (
            /* STEP 2: OTP VERIFICATION */
            <form onSubmit={handleVerifyOtpSubmit} className="p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleBackFromOtp}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#00254f]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#fe7702]" /> Step 2 of 2: Email OTP
                </span>
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {pendingOtp.flow === 'recovery'
                    ? 'Verify OTP & Reset Password'
                    : pendingOtp.flow === 'signup'
                    ? 'Confirm Your Email with OTP'
                    : 'Enter Login OTP'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  We sent a verification code to{' '}
                  <span className="font-bold text-slate-800">{pendingOtp.email}</span>
                </p>
              </div>

              {infoMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email OTP Code *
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
                    placeholder="Enter 6-digit OTP"
                    className="w-full pl-10 pr-4 py-2.5 text-base font-bold tracking-[0.28em] text-center border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                  />
                </div>
              </div>

              {pendingOtp.flow === 'recovery' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={stayLoggedIn}
                  onChange={(e) => setStayLoggedIn(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#00254f] focus:ring-[#00254f]"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Stay logged in{' '}
                  <span className="font-normal text-slate-500">(until I click Logout)</span>
                </span>
              </label>

              <button
                type="submit"
                disabled={busy || otpCode.length < 6}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-[#fe7702]" />
                {busy
                  ? 'Verifying OTP...'
                  : pendingOtp.flow === 'recovery'
                  ? 'Reset Password & Login'
                  : 'Verify OTP & Login'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={cooldown > 0 || busy}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#00254f] hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowOtpHelp((v) => !v)}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700 font-medium"
                >
                  <HelpCircle className="w-3.5 h-3.5" /> OTP not showing?
                </button>
              </div>

              {showOtpHelp && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">One-Time Supabase Email OTP Setting:</p>
                  <p>
                    In Supabase Dashboard → <b>Authentication → Email Templates</b> (Magic Link &amp;
                    Confirm Signup), add{' '}
                    <code className="px-1 py-0.5 bg-slate-200 rounded text-[10px]">
                      {'{{ .Token }}'}
                    </code>{' '}
                    to the email body so your email shows the 6-digit OTP code. (If you receive a
                    link instead, clicking it in this browser will also verify you.)
                  </p>
                </div>
              )}
            </form>
          ) : (
            /* STEP 1: EMAIL + PASSWORD */
            <div>
              {/* Tabs */}
              <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => switchTab('signin')}
                  className={`py-3.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    tab === 'signin' || tab === 'forgot'
                      ? 'bg-white text-[#00254f] border-b-2 border-[#fe7702]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className={`py-3.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    tab === 'signup'
                      ? 'bg-white text-[#00254f] border-b-2 border-[#fe7702]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {tab === 'signin' && (
                <form onSubmit={handleSignInSubmit} className="p-6 sm:p-7 space-y-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">Sign In to ERP</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter Email ID &amp; Password — we will verify with an Email OTP.
                    </p>
                  </div>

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
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Password *
                      </label>
                      <button
                        type="button"
                        onClick={() => switchTab('forgot')}
                        className="text-[11px] font-semibold text-[#00254f] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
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

                  <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={stayLoggedIn}
                      onChange={(e) => setStayLoggedIn(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#00254f] focus:ring-[#00254f]"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <span className="font-bold block">Stay logged in</span>
                      <span className="text-[11px] text-slate-500">
                        Keep me signed in on this browser until I manually click Logout
                      </span>
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#fe7702]" />
                    {busy ? 'Checking Password & Sending OTP...' : 'Continue with OTP'}
                  </button>
                </form>
              )}

              {tab === 'signup' && (
                <form onSubmit={handleSignUpSubmit} className="p-6 sm:p-7 space-y-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">Create Admin Account</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Register with Email &amp; Password, then verify via Email OTP.
                    </p>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                      {errorMsg}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name (Optional)
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Het Patel"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email ID *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={stayLoggedIn}
                      onChange={(e) => setStayLoggedIn(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#00254f] focus:ring-[#00254f]"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <span className="font-bold block">Stay logged in</span>
                      <span className="text-[11px] text-slate-500">
                        Stay logged in until manual Logout
                      </span>
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-md transition-colors"
                  >
                    {busy ? 'Creating Account...' : 'Create Account & Send OTP'}
                  </button>
                </form>
              )}

              {tab === 'forgot' && (
                <form onSubmit={handleForgotSubmit} className="p-6 sm:p-7 space-y-4">
                  <button
                    type="button"
                    onClick={() => switchTab('signin')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#00254f]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                  </button>

                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">Reset Password via OTP</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter your Email ID to receive a 6-digit password reset OTP.
                    </p>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                      {errorMsg}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Registered Email ID *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-[#00254f] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#00254f] hover:bg-[#001d3f] disabled:opacity-60 text-white text-sm font-bold shadow-md transition-colors"
                  >
                    {busy ? 'Sending Reset OTP...' : 'Send Reset OTP'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-blue-200/70 mt-4">
          Flyash Bricks ERP • Protected by Email + Password + OTP
        </p>
      </div>
    </div>
  );
};
