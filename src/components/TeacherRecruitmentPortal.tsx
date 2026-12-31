import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  LogOut,
  MapPin,
  Upload,
  UserPlus,
} from 'lucide-react';
import { apiRequest, formatDateShort, humanizeStatus, readFileAsBase64, readPassportPhotoAsBase64, setAuthToken } from '../lib/api';
import type { CmsContent, JobVacancy, SafeUser, VacancyApplication } from '../shared/types';

const LOGO_URL = '/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png';
const FACULTY_IMG = '/src/assets/images/teachers_diverse_faculty_1798739641889.jpg';

interface TeacherRecruitmentPortalProps {
  cms: CmsContent;
  currentUser: SafeUser | null;
  onAuthenticated: (user: SafeUser) => void;
  onLogout: () => void;
  onBack: () => void;
}

export const TeacherRecruitmentPortal: React.FC<TeacherRecruitmentPortalProps> = ({
  cms,
  currentUser,
  onAuthenticated,
  onLogout,
  onBack,
}) => {
  const [vacancies, setVacancies] = useState<JobVacancy[]>([]);
  const [myApps, setMyApps] = useState<VacancyApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVacancy, setSelectedVacancy] = useState<JobVacancy | null>(null);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Email + Password ONLY credentials (No Google Sign-In)
  const [regForm, setRegForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [regPhoto, setRegPhoto] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  // Application form
  const [appForm, setAppForm] = useState({
    phone: '',
    countryCity: '',
    highestQualification: '',
    yearsExperience: '2',
    subjectsOffered: '',
    coverNote: '',
  });
  const [cvUpload, setCvUpload] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);

  const isApplicant = currentUser?.role === 'applicant';

  const loadVacancies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ vacancies: JobVacancy[] }>('/api/public/vacancies', { auth: false });
      setVacancies(res.vacancies);
      if (res.vacancies.length > 0) {
        setSelectedVacancy((prev) => prev || res.vacancies[0]);
      }
      if (isApplicant) {
        const mine = await apiRequest<{ applications: VacancyApplication[] }>('/api/recruitment/my-applications');
        setMyApps(mine.applications);
      } else {
        setMyApps([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load current vacancies.');
    } finally {
      setLoading(false);
    }
  }, [isApplicant]);

  useEffect(() => {
    loadVacancies();
  }, [loadVacancies]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (regForm.password !== regForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!regPhoto) {
      setError('A passport photograph (PNG or JPEG, max 2 MB) is compulsory to register.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/register-applicant', {
        method: 'POST',
        body: {
          fullName: regForm.fullName,
          email: regForm.email,
          password: regForm.password,
          passportPhoto: regPhoto,
        },
        auth: false,
      });
      setAuthToken(res.token);
      setNotice('Account created with email, password, and passport photograph. You may now apply for any open vacancy.');
      setRegForm({ fullName: '', email: '', password: '', confirmPassword: '' });
      setRegPhoto(null);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: { email: loginForm.email, password: loginForm.password },
        auth: false,
      });
      setAuthToken(res.token);
      setLoginForm({ email: '', password: '' });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVacancy) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await apiRequest('/api/recruitment/apply', {
        method: 'POST',
        body: {
          vacancyId: selectedVacancy.id,
          fullName: currentUser?.fullName,
          ...appForm,
          yearsExperience: Number(appForm.yearsExperience),
          cvUpload,
        },
      });
      setNotice(`Application submitted for "${selectedVacancy.title}". Track its status below.`);
      setAppForm({
        phone: '',
        countryCity: '',
        highestQualification: '',
        yearsExperience: '2',
        subjectsOffered: '',
        coverNote: '',
      });
      setCvUpload(null);
      await loadVacancies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const alreadyApplied = selectedVacancy
    ? myApps.some((a) => a.vacancyId === selectedVacancy.id)
    : false;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-3 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={LOGO_URL}
              alt="SNCL ACADEMY Logo"
              className="h-10 w-10 object-contain shrink-0"
            />
            <div className="truncate">
              <div className="text-sm font-extrabold tracking-tight text-blue-950">{cms.schoolName}</div>
              <div className="text-[11px] text-slate-500">Teacher &amp; Staff Recruitment Portal</div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {isApplicant ? (
              <div className="flex items-center gap-3 text-xs">
                <span className="hidden sm:inline text-slate-600">{currentUser.email}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : null}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Website
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 space-y-10">
        {/* Recruitment Hero */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-4">
            <p className="text-xs font-medium text-purple-800">
              Now Hiring Educators Across Africa, Saudi Arabia &amp; the Arab World
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 text-balance">
              Teach &amp; Support Learners Remotely from Home
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              Join our diverse faculty of African, Saudi, and Arab educators delivering structured live classes to kids, teens, and adult learners. Browse open vacancies below and create a candidate account using your <strong>email address and password</strong>.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 w-fit">
              <Lock className="w-4 h-4 text-blue-900 shrink-0" />
              Email &amp; Password Registration Only — Automatic Google Sign-In is disabled on this portal.
            </div>
          </div>
          <div className="lg:col-span-5 bg-slate-100 min-h-[260px]">
            <img
              src={FACULTY_IMG}
              alt="Saudi and African teachers conducting a live virtual lesson together"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        {error && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">{error}</div>
        )}
        {notice && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
            {notice}
          </div>
        )}

        {/* Open Vacancies & Application Workspace */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Advertised Vacancies List */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-blue-800" />
                Open Staff &amp; Teaching Vacancies ({vacancies.length})
              </h2>
            </div>

            {loading ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                Loading advertised positions...
              </div>
            ) : vacancies.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                No open vacancies are currently published. Please check back soon.
              </div>
            ) : (
              <div className="space-y-3">
                {vacancies.map((vac) => {
                  const isSelected = selectedVacancy?.id === vac.id;
                  const applied = myApps.some((a) => a.vacancyId === vac.id);
                  return (
                    <button
                      key={vac.id}
                      type="button"
                      onClick={() => {
                        setSelectedVacancy(vac);
                        setError('');
                      }}
                      className={`w-full text-left p-5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-blue-50/50 border-blue-800'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-bold text-slate-900">{vac.title}</h3>
                        {applied && (
                          <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                            Applied
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        <span>{vac.department}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{vac.employmentType}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{vac.summary}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {vac.location}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          Deadline: {formatDateShort(vac.deadline)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Vacancy Details + Email/Password Registration or Application Form */}
          <div className="lg:col-span-6 space-y-6">
            {selectedVacancy && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="space-y-1 border-b border-slate-200 pb-4">
                  <div className="text-xs text-purple-800 font-medium">
                    {selectedVacancy.department} · {selectedVacancy.employmentType}
                  </div>
                  <h2 className="text-xl font-bold text-slate-950">{selectedVacancy.title}</h2>
                  <div className="text-xs text-slate-500">
                    {selectedVacancy.location} · Languages: {selectedVacancy.languagesRequired}
                  </div>
                  <div className="text-xs font-mono text-blue-900 pt-1">
                    {selectedVacancy.compensationRange} · Closes {formatDateShort(selectedVacancy.deadline)}
                  </div>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{selectedVacancy.summary}</p>
                {selectedVacancy.requirements.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-900">Key Requirements</div>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                      {selectedVacancy.requirements.map((req) => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Auth Gate OR Application Form */}
            {!isApplicant ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-blue-800" />
                    Candidate Registration &amp; Sign In
                  </h3>
                  <p className="text-xs text-slate-600">
                    Register or sign in strictly with your <strong>email address and password</strong> to apply for teaching and staff vacancies. Google automatic sign-in is not available here.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setError('');
                    }}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      authMode === 'register' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Create Account (Email)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setError('');
                    }}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      authMode === 'login' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Sign In (Email)
                  </button>
                </div>

                {authMode === 'register' ? (
                  <form onSubmit={handleRegister} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={regForm.fullName}
                        onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                        placeholder="e.g., Dr. Layla Al-Harbi or Mr. Musa Ibrahim"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Email Address *</label>
                      <input
                        type="email"
                        required
                        value={regForm.email}
                        onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                        placeholder="you@domain.com"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Password (min 8 chars) *</label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={regForm.password}
                          onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Confirm Password *</label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={regForm.confirmPassword}
                          onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 flex items-center gap-3">
                      <div className="w-14 h-16 rounded border border-[#0F2557]/30 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {regPhoto ? (
                          <img
                            src={regPhoto.base64Data}
                            alt="Applicant passport photograph preview"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <Camera className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="font-semibold text-slate-900">
                          Compulsory Passport Photograph * <span className="text-red-700">(Required)</span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          PNG or JPEG, max 2 MB. Used on your official Staff ID Card if appointed.
                        </p>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded-md cursor-pointer">
                          <Upload className="w-3 h-3" />
                          {regPhoto ? `Change (${regPhoto.originalName})` : 'Upload Passport Photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setError('');
                              try {
                                setRegPhoto(await readPassportPhotoAsBase64(file));
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Invalid passport photograph.');
                              }
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {submitting ? 'Creating Account...' : 'Register with Email & Password'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLogin} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Registered Email *</label>
                      <input
                        type="email"
                        required
                        value={loginForm.email}
                        onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Password *</label>
                      <input
                        type="password"
                        required
                        value={loginForm.password}
                        onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {submitting ? 'Signing In...' : 'Sign In with Email & Password'}
                    </button>
                  </form>
                )}
              </div>
            ) : selectedVacancy ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-base font-bold text-slate-950">
                  Apply for: {selectedVacancy.title}
                </h3>
                {alreadyApplied ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    You have already submitted an application for this position. Track its status below.
                  </div>
                ) : (
                  <form onSubmit={handleSubmitApplication} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Phone / WhatsApp *</label>
                        <input
                          type="tel"
                          required
                          value={appForm.phone}
                          onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })}
                          placeholder="+966 or +234 ..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">City &amp; Country *</label>
                        <input
                          type="text"
                          required
                          value={appForm.countryCity}
                          onChange={(e) => setAppForm({ ...appForm, countryCity: e.target.value })}
                          placeholder="e.g., Riyadh, Saudi Arabia / Kano, Nigeria"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-700 mb-1">Highest Qualification *</label>
                        <input
                          type="text"
                          required
                          value={appForm.highestQualification}
                          onChange={(e) => setAppForm({ ...appForm, highestQualification: e.target.value })}
                          placeholder="e.g., B.Ed Mathematics, M.Sc Physics"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Years Experience *</label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          required
                          value={appForm.yearsExperience}
                          onChange={(e) => setAppForm({ ...appForm, yearsExperience: e.target.value })}
                          className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Subjects / Areas You Teach</label>
                      <input
                        type="text"
                        value={appForm.subjectsOffered}
                        onChange={(e) => setAppForm({ ...appForm, subjectsOffered: e.target.value })}
                        placeholder="e.g., Mathematics, Arabic, Phonics, English"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Cover Note &amp; Teaching Availability *</label>
                      <textarea
                        rows={4}
                        required
                        value={appForm.coverNote}
                        onChange={(e) => setAppForm({ ...appForm, coverNote: e.target.value })}
                        placeholder="Summarize your online teaching experience, languages spoken, and preferred hours..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <label className="block p-3.5 border border-dashed border-slate-300 rounded-lg hover:border-blue-700 cursor-pointer bg-slate-50/70">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <Upload className="w-4 h-4 text-blue-800" />
                        {cvUpload ? `Attached: ${cvUpload.originalName}` : 'Attach CV / Resume (PDF, PNG, JPEG — max 2 MB)'}
                      </div>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setCvUpload(await readFileAsBase64(file));
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Invalid file');
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 text-sm font-semibold text-white bg-purple-800 hover:bg-purple-900 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {submitting ? 'Submitting Application...' : 'Submit Teacher / Staff Application'}
                    </button>
                  </form>
                )}
              </div>
            ) : null}
          </div>
        </section>

        {/* Candidate Submitted Applications */}
        {isApplicant && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-800" />
              My Submitted Recruitment Applications
            </h2>
            {myApps.length === 0 ? (
              <p className="text-xs text-slate-500">You have not submitted any vacancy applications yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Position</th>
                      <th className="py-2.5 px-3">Submitted</th>
                      <th className="py-2.5 px-3">Qualification</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Recruitment Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myApps.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{a.vacancyTitle}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{formatDateShort(a.createdAt)}</td>
                        <td className="py-2.5 px-3">{a.highestQualification}</td>
                        <td className="py-2.5 px-3 font-semibold text-purple-900">{humanizeStatus(a.status)}</td>
                        <td className="py-2.5 px-3 text-slate-600">{a.reviewNote || 'Pending HR review'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
