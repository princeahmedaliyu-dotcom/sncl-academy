import React, { useEffect, useState } from 'react';
import { ArrowLeft, Camera, KeyRound, Lock, ShieldCheck, Upload, UserCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest, readPassportPhotoAsBase64, setAuthToken } from '../lib/api';
import type { SafeUser } from '../shared/types';

interface AuthPortalModalProps {
  initialTab?: 'student' | 'staff' | 'super_admin' | 'activate' | 'reset';
  prefillToken?: string;
  onAuthenticated: (user: SafeUser) => void;
  onOpenCareers?: () => void;
  onBack: () => void;
}

interface SuperAdminStatusResponse {
  designated: Array<{ email: string; claimed: boolean; envOverrideActive: boolean }>;
  envPasscodeConfigured: boolean;
  googleSignInConfigured: boolean;
}

export const AuthPortalModal: React.FC<AuthPortalModalProps> = ({
  initialTab = 'student',
  prefillToken = '',
  onAuthenticated,
  onOpenCareers,
  onBack,
}) => {
  const [tab, setTab] = useState<'student' | 'staff' | 'super_admin' | 'activate' | 'reset'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [claimEmail, setClaimEmail] = useState('aliyugentleahmed@gmail.com');
  const [claimName, setClaimName] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [activationToken, setActivationToken] = useState(prefillToken);
  const [activationPassword, setActivationPassword] = useState('');
  const [activationPhoto, setActivationPhoto] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [saStatus, setSaStatus] = useState<SuperAdminStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    apiRequest<SuperAdminStatusResponse>('/api/auth/super-admin-status', { auth: false })
      .then((res) => {
        setSaStatus(res);
        const unclaimed = res.designated.find((d) => !d.claimed);
        if (unclaimed) setClaimEmail(unclaimed.email);
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSuperAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/super-admin-claim', {
        method: 'POST',
        body: { email: claimEmail, password: claimPassword, fullName: claimName || undefined },
        auth: false,
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim Super Admin identity.');
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/activate', {
        method: 'POST',
        body: {
          token: activationToken,
          password: activationPassword,
          passportPhoto: activationPhoto || undefined,
        },
        auth: false,
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-request', {
        method: 'POST',
        body: { email: resetEmail },
        auth: false,
      });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-confirm', {
        method: 'POST',
        body: { token: resetToken, newPassword: resetPassword },
        auth: false,
      });
      setNotice(res.message);
      setTab('student');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  const unclaimedDesignated = saStatus?.designated.filter((d) => !d.claimed && !d.envOverrideActive) || [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to SNCL ACADEMY Website
          </button>
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png"
              alt="SNCL ACADEMY Logo"
              className="w-9 h-9 object-contain shrink-0"
            />
            <span>SNCL ACADEMY</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="space-y-1 mb-6">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Portal Authentication</h1>
            <p className="text-sm text-slate-600">
              Sign in securely with server-verified role access for Students, Teachers, Administrators, or Super Admins.
            </p>
          </div>

          {/* Interactive Role/Flow Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            {(
              [
                { id: 'student', label: 'Student Login' },
                { id: 'staff', label: 'Teacher & Staff' },
                { id: 'super_admin', label: 'Super Admin' },
                { id: 'activate', label: 'Activate Account' },
                { id: 'reset', label: 'Reset Password' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'super_admin' && !email) {
                    setEmail(claimEmail || 'aliyugentleahmed@gmail.com');
                  }
                  setError('');
                  setNotice('');
                }}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-white text-blue-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {(tab === 'student' || tab === 'staff' || tab === 'super_admin') && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    tab === 'super_admin'
                      ? 'aliyugentleahmed@gmail.com'
                      : tab === 'staff'
                        ? 'teacher.math@sncl.edu.ng'
                        : 'student.paid@sncl.edu.ng'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                />
                {tab === 'super_admin' && saStatus?.designated && saStatus.designated.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {saStatus.designated.map((d) => (
                      <button
                        key={d.email}
                        type="button"
                        onClick={() => {
                          setEmail(d.email);
                          setClaimEmail(d.email);
                        }}
                        className={`text-[11px] px-2 py-1 rounded border transition-colors cursor-pointer ${
                          email.toLowerCase() === d.email.toLowerCase()
                            ? 'bg-purple-50 border-purple-300 text-purple-900 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {d.email}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loading ? 'Verifying Credentials...' : 'Sign In to Portal'}
              </button>

              {/* Google Sign-In Status Note (explicitly disabled for Teacher/Staff Recruitment applicants) */}
              {tab === 'staff' ? (
                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Applying for a teaching or staff vacancy? New applicants must register with an <strong>email address and password only</strong> — automatic Google Sign-In is not permitted for recruitment accounts.
                  </p>
                  {onOpenCareers && (
                    <button
                      type="button"
                      onClick={onOpenCareers}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-900 border border-blue-200 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Open Teacher &amp; Staff Vacancies Portal
                    </button>
                  )}
                </div>
              ) : (
                <div className="pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={!saStatus?.googleSignInConfigured}
                    onClick={() =>
                      setNotice(
                        'Google OAuth Sign-In activates once GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are configured in server environment secrets.'
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 bg-slate-50 hover:bg-slate-100 disabled:opacity-70 transition-colors cursor-pointer"
                  >
                    Continue with Verified Google Workspace Account
                    {!saStatus?.googleSignInConfigured && ' (Requires Server OAuth Env)'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* First-Run Super Admin Identity Verification & Claim Form */}
          {tab === 'super_admin' && unclaimedDesignated.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-purple-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  First-Run Designated Super Admin Provisioning
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Entering a designated email alone never grants access. Provision your Primary Super Admin password below (stored server-side using salted scrypt hashing). Once claimed, this form locks automatically for that email.
                </p>
              </div>
              <form onSubmit={handleSuperAdminClaim} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designated Super Admin Identity
                  </label>
                  <select
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {unclaimedDesignated.map((d) => (
                      <option key={d.email} value={d.email}>
                        {d.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Display Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                    placeholder="e.g., Ahmed Aliyu — Primary Super Admin"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Create Strong Super Admin Password (min. 10 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={claimPassword}
                    onChange={(e) => setClaimPassword(e.target.value)}
                    placeholder="At least 10 characters"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  Claim & Secure Super Admin Account
                </button>
              </form>
            </div>
          )}

          {tab === 'activate' && (
            <form onSubmit={handleActivate} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Enter the expiring Activation Token issued after Admission Approval or Staff Invitation to establish your own password. Plaintext passwords are never emailed.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Activation or Invitation Token
                </label>
                <input
                  type="text"
                  required
                  value={activationToken}
                  onChange={(e) => setActivationToken(e.target.value)}
                  placeholder="ACT-... or INV-..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Set Account Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={activationPassword}
                  onChange={(e) => setActivationPassword(e.target.value)}
                  placeholder="Choose a secure password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="p-3.5 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 flex items-center gap-3 text-xs">
                <div className="w-14 h-16 rounded border border-[#0F2557]/30 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  {activationPhoto ? (
                    <img
                      src={activationPhoto.base64Data}
                      alt="Passport photo preview"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <Camera className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="font-semibold text-slate-900">Passport Photograph (PNG/JPEG, max 2 MB)</div>
                  <p className="text-[11px] text-slate-600">
                    Compulsory for invited staff without a photo on file (used on your Staff ID Card PDF). Optional for students who uploaded one during application.
                  </p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded-md cursor-pointer">
                    <Upload className="w-3 h-3" />
                    {activationPhoto ? `Change (${activationPhoto.originalName})` : 'Upload Passport Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setError('');
                        try {
                          setActivationPhoto(await readPassportPhotoAsBase64(file));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Invalid passport photo.');
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
              >
                Activate Account & Sign In
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <div className="space-y-6">
              <form onSubmit={handleResetRequest} className="space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">1. Request Expiring Reset Token</h2>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Your account email address"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                >
                  Send Reset Token
                </button>
              </form>
              <form onSubmit={handleResetConfirm} className="space-y-3 pt-5 border-t border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">2. Confirm New Password</h2>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Reset token (RST-...)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="New password (min. 8 characters)"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg cursor-pointer"
                >
                  Update Password & Revoke Old Sessions
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right Side: Security Architecture & Development Testing Accounts */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-800" />
              Role-Based Access Safeguards
            </h2>
            <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <li>
                <strong className="text-slate-900">Server-Side Authorization:</strong> Every API route validates Bearer sessions, role permissions, and class isolation on the server.
              </li>
              <li>
                <strong className="text-slate-900">School-Fee Learning Gate:</strong> Approved students cannot access courses, Google Meet classes, or assessments until Finance verifies tuition.
              </li>
              <li>
                <strong className="text-slate-900">Designated Super Admins:</strong> aliyugentleahmed@gmail.com, alyugentleahmed@gmail.com, and snclglobalacademy@gmail.com require password provisioning or server SUPER_ADMIN_PASSCODE.
              </li>
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Development Preview Test Accounts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Clearly labeled non-production accounts for verifying role isolation and tuition gating. Click any role to pre-fill credentials.
              </p>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {[
                { label: 'Paid Student (JSS2 — LMS Unlocked)', email: 'student.paid@sncl.edu.ng', pass: 'Student#2026', targetTab: 'student' as const },
                { label: 'Admitted Student (SSS1 — Tuition Gate Locked)', email: 'student.unpaid@sncl.edu.ng', pass: 'Student#2026', targetTab: 'student' as const },
                { label: 'Subject Teacher (JSS2 / SSS1 / Primary 5)', email: 'teacher.math@sncl.edu.ng', pass: 'Teacher#2026', targetTab: 'staff' as const },
                { label: 'Finance Officer (Payment Verification)', email: 'finance@sncl.edu.ng', pass: 'Finance#2026', targetTab: 'staff' as const },
                { label: 'Admissions Officer (Application Review)', email: 'admissions@sncl.edu.ng', pass: 'Admissions#2026', targetTab: 'staff' as const },
              ].map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setTab(acct.targetTab);
                    setEmail(acct.email);
                    setPassword(acct.pass);
                    setError('');
                  }}
                  className="w-full py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-slate-900">{acct.label}</div>
                    <div className="font-mono text-[11px] text-slate-500">{acct.email}</div>
                  </div>
                  <span className="text-blue-800 font-medium whitespace-nowrap shrink-0">Fill</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
