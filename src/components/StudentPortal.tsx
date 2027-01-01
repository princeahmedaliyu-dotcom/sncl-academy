import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  HelpCircle,
  IdCard,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Video,
} from 'lucide-react';
import { apiRequest, formatDateShort, formatDateTime, formatNgn, humanizeStatus, readFileAsBase64 } from '../lib/api';
import type {
  AcademicResult,
  Assessment,
  ClassAnnouncement,
  ClassLevel,
  CmsContent,
  CurriculumResource,
  ForumPost,
  IdCardPayload,
  LiveLesson,
  OfficialDocument,
  PaymentRecord,
  SafeUser,
  StudentProfile,
  Subject,
  Submission,
  SupportTicket,
} from '../shared/types';
import { CloudNotesPanel } from './CloudNotesPanel';
import { IdCardModal } from './IdCardModal';
import { PrintableDocumentModal } from './PrintableDocumentModal';

interface StudentPortalProps {
  user: SafeUser;
  cms: CmsContent;
  onLogout: () => void;
}

interface StudentDashboardData {
  student: StudentProfile;
  classLevel: ClassLevel;
  outstandingBalanceNgn: number;
  payments: PaymentRecord[];
  documents: OfficialDocument[];
  results: AcademicResult[];
  supportTickets: SupportTicket[];
  calendarItems: CmsContent['calendarItems'];
  bankDetails: { bankName: string; bankAccountName: string; bankAccountNumber: string };
  currentSession: string;
  currentTerm: string;
}

interface LmsWorkspaceData {
  classLevelId: string;
  completedResourceIds: string[];
  subjects: Subject[];
  resources: CurriculumResource[];
  liveLessons: LiveLesson[];
  announcements: ClassAnnouncement[];
  assessments: Assessment[];
  submissions: Submission[];
  forumPosts: ForumPost[];
  classmates: Array<{ studentIdCode: string; displayName: string }>;
}

type StudentTab =
  | 'overview'
  | 'courses'
  | 'live_classes'
  | 'assessments'
  | 'results'
  | 'tuition'
  | 'forum'
  | 'cloud_notes'
  | 'support';

export const StudentPortal: React.FC<StudentPortalProps> = ({ user, cms, onLogout }) => {
  const [tab, setTab] = useState<StudentTab>('overview');
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [lms, setLms] = useState<LmsWorkspaceData | null>(null);
  const [lmsLockedMsg, setLmsLockedMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Course viewer state
  const [activeSubjectId, setActiveSubjectId] = useState<string>('');
  const [activeResourceId, setActiveResourceId] = useState<string>('');

  // Tuition submission state
  const [tuitionRef, setTuitionRef] = useState('');
  const [tuitionAmount, setTuitionAmount] = useState('');
  const [tuitionMethod, setTuitionMethod] = useState('Bank Transfer (Manual Verification)');
  const [tuitionUpload, setTuitionUpload] = useState<{ base64Data: string; originalName: string; mimeType: string } | null>(null);

  // Assessment state
  const [activeAssessmentId, setActiveAssessmentId] = useState<string>('');
  const [writtenAnswer, setWrittenAnswer] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);

  // Forum & Support state
  const [forumSubjectId, setForumSubjectId] = useState('');
  const [forumMsg, setForumMsg] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  // Printable document & plastic ID card modals
  const [previewDoc, setPreviewDoc] = useState<OfficialDocument | null>(null);
  const [idCard, setIdCard] = useState<IdCardPayload | null>(null);
  const [loadingIdCard, setLoadingIdCard] = useState(false);

  const handleOpenIdCard = async () => {
    setError('');
    setNotice('');
    setLoadingIdCard(true);
    try {
      const res = await apiRequest<{ idCard: IdCardPayload }>('/api/id-card/me');
      setIdCard(res.idCard);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Student ID Card is not yet available.');
    } finally {
      setLoadingIdCard(false);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dash = await apiRequest<StudentDashboardData>('/api/student/dashboard');
      setDashboard(dash);
      if (!tuitionAmount && dash.outstandingBalanceNgn > 0) {
        setTuitionAmount(String(dash.outstandingBalanceNgn));
      }

      try {
        const lmsRes = await apiRequest<LmsWorkspaceData>('/api/lms/workspace');
        setLms(lmsRes);
        setLmsLockedMsg(null);
        if (lmsRes.subjects.length > 0 && !activeSubjectId) {
          setActiveSubjectId(lmsRes.subjects[0].id);
          setForumSubjectId(lmsRes.subjects[0].id);
        }
      } catch (lmsErr) {
        const typed = lmsErr as Error & { code?: string };
        setLms(null);
        setLmsLockedMsg(
          typed.message ||
            'Learning resources are restricted until term tuition payment is verified by Finance.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student dashboard.');
    } finally {
      setLoading(false);
    }
  }, [activeSubjectId, tuitionAmount]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitTuition = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/student/tuition-payment', {
        method: 'POST',
        body: {
          paymentReference: tuitionRef,
          amountNgn: Number(tuitionAmount),
          paymentMethod: tuitionMethod,
          evidenceUpload: tuitionUpload,
        },
      });
      setTuitionRef('');
      setTuitionUpload(null);
      setNotice(
        'Tuition payment evidence submitted for Finance Officer review. Learning access will unlock once verified.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit tuition evidence.');
    }
  };

  const handleMarkResourceComplete = async (resourceId: string) => {
    try {
      const res = await apiRequest<{ completedResourceIds: string[] }>('/api/lms/progress', {
        method: 'POST',
        body: { resourceId },
      });
      setLms((prev) => (prev ? { ...prev, completedResourceIds: res.completedResourceIds } : prev));
      setNotice('Lesson progress saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update progress.');
    }
  };

  const handleSubmitAssessment = async (assessment: Assessment) => {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ submission: Submission }>(`/api/lms/assessments/${assessment.id}/submit`, {
        method: 'POST',
        body:
          assessment.questions.length > 0
            ? { selectedAnswers: quizAnswers }
            : { responseText: writtenAnswer },
      });
      setWrittenAnswer('');
      setQuizAnswers([]);
      setActiveAssessmentId('');
      setNotice(
        res.submission.status === 'auto_graded'
          ? `Quiz submitted and auto-marked: ${res.submission.score} / ${assessment.maxScore}.`
          : 'Assignment submitted successfully for teacher review.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  const handlePostForum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forumMsg.trim()) return;
    try {
      await apiRequest('/api/lms/forum', {
        method: 'POST',
        body: { subjectId: forumSubjectId || lms?.subjects[0]?.id, message: forumMsg },
      });
      setForumMsg('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post message.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/student/support', {
        method: 'POST',
        body: { subject: ticketSubject, message: ticketMessage },
      });
      setTicketSubject('');
      setTicketMessage('');
      setNotice('Support request logged with SNCL ACADEMY Student Support.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit support request.');
    }
  };

  const student = dashboard?.student;
  const activeSubject = lms?.subjects.find((s) => s.id === activeSubjectId) || lms?.subjects[0];
  const subjectResources = lms?.resources.filter((r) => r.subjectId === activeSubject?.id) || [];
  const activeResource =
    subjectResources.find((r) => r.id === activeResourceId) || subjectResources[0] || null;

  const renderLockedGate = () => (
    <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-5">
      <div className="flex items-center gap-3 text-purple-900">
        <Lock className="w-6 h-6 shrink-0" />
        <h2 className="text-xl font-bold text-slate-950">Learning Access Locked Pending Tuition Verification</h2>
      </div>
      <p className="text-sm text-slate-600 leading-relaxed">{lmsLockedMsg}</p>
      {dashboard && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-slate-200 text-xs">
          <div>
            <div className="text-slate-500">Enrolled Class</div>
            <div className="font-bold text-slate-900 mt-1">{dashboard.classLevel?.name}</div>
          </div>
          <div>
            <div className="text-slate-500">Outstanding Tuition</div>
            <div className="font-mono font-bold text-purple-900 mt-1 tabular-nums">
              {formatNgn(dashboard.outstandingBalanceNgn)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Fee Status</div>
            <div className="font-semibold text-amber-700 mt-1">{humanizeStatus(dashboard.student.tuitionStatus)}</div>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setTab('tuition')}
        className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
      >
        Submit Term Tuition Payment Evidence
      </button>
    </div>
  );

  const navItems: Array<{ id: StudentTab; label: string; icon: React.ReactNode; gated?: boolean }> = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'courses', label: 'Subjects & Library', icon: <BookOpen className="w-4 h-4" />, gated: true },
    { id: 'live_classes', label: 'Live Lessons', icon: <Video className="w-4 h-4" />, gated: true },
    { id: 'assessments', label: 'Assignments & Quizzes', icon: <FileText className="w-4 h-4" />, gated: true },
    { id: 'results', label: 'Results & Documents', icon: <Award className="w-4 h-4" /> },
    { id: 'tuition', label: 'Tuition & Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'forum', label: 'Class Forum', icon: <MessageSquare className="w-4 h-4" />, gated: true },
    { id: 'cloud_notes', label: 'Cloud Notes', icon: <BookMarked className="w-4 h-4" /> },
    { id: 'support', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src="/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png"
            alt="SNCL ACADEMY Logo"
            className="w-9 h-9 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-blue-950 truncate">{cms.schoolName}</div>
            <div className="text-[11px] text-slate-500">Student Learning Portal</div>
          </div>
        </div>
        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const isLocked = Boolean(item.gated && lmsLockedMsg);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  setNotice('');
                }}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {isLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
              </button>
            );
          })}
        </nav>
        <div className="hidden lg:block mt-auto p-4 border-t border-slate-200 text-xs space-y-2">
          <div className="font-semibold text-slate-900 truncate">{user.fullName}</div>
          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
            {student?.studentIdCode || 'Student'}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-red-700 font-medium pt-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 truncate">
            <span>Student Portal</span>
            <span aria-hidden="true"> / </span>
            <span className="font-semibold text-slate-900">{dashboard?.classLevel?.name || 'Enrolled Class'}</span>
            {dashboard && (
              <>
                <span aria-hidden="true"> · </span>
                <span>
                  {dashboard.currentSession} ({dashboard.currentTerm})
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </header>

        <main className="p-6 max-w-6xl w-full mx-auto space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">{error}</div>
          )}
          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading your verified academic records...
            </div>
          ) : !dashboard || !student ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-red-700">
              Could not locate student profile.
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  {!student.learningAccessEnabled && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-amber-950 flex items-center gap-2">
                          <Lock className="w-4 h-4" />
                          Tuition Verification Required to Unlock Learning Library
                        </div>
                        <p className="text-xs text-amber-900 leading-relaxed">
                          Your admission to {dashboard.classLevel.name} is approved. Submit your{' '}
                          <span className="font-mono font-semibold">{formatNgn(dashboard.outstandingBalanceNgn)}</span>{' '}
                          tuition evidence for Finance verification to activate subjects, Google Meet lessons, and quizzes.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('tuition')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Go to Tuition
                      </button>
                    </div>
                  )}

                  {/* Profile & Academic Standing Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Student ID</div>
                      <div className="font-mono text-base font-bold text-blue-950 mt-1 tabular-nums">
                        {student.studentIdCode}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{dashboard.classLevel.name}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Admission &amp; LMS Access</div>
                      <div className="text-base font-bold text-slate-900 mt-1">
                        {student.learningAccessEnabled ? 'Active Learning Access' : 'Restricted (Awaiting Fee)'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Admission: {humanizeStatus(student.admissionStatus)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Tuition Balance</div>
                      <div className="font-mono text-base font-bold text-purple-900 mt-1 tabular-nums">
                        {formatNgn(dashboard.outstandingBalanceNgn)}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Paid: <span className="font-mono tabular-nums">{formatNgn(student.paidNgn)}</span> ·{' '}
                        {humanizeStatus(student.tuitionStatus)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Completed Lessons</div>
                      <div className="font-mono text-base font-bold text-slate-900 mt-1 tabular-nums">
                        {lms ? `${lms.completedResourceIds.length} / ${lms.resources.length}` : 'Locked'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {lms ? `${lms.subjects.length} Enrolled Subjects` : 'Unlocks after tuition verification'}
                      </div>
                    </div>
                  </div>

                  {/* Printable Plastic Student ID Card Action Banner */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                        <IdCard className="w-5 h-5 text-blue-900" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold text-slate-950">
                          Official Plastic Student ID Card (CR80 Print PDF)
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {student.registrationFeeVerified
                            ? `Issued for ${student.studentIdCode}. Download your front-and-back CR80 PDF (85.6mm × 54mm) formatted for printing on a plastic ID card.`
                            : 'Locked until your ₦10,000 registration fee is verified and acknowledged by Admin/Finance.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={loadingIdCard || !student.registrationFeeVerified}
                      onClick={handleOpenIdCard}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F2557] hover:bg-blue-950 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <IdCard className="w-4 h-4" />
                      {loadingIdCard ? 'Loading ID...' : 'Download Student ID Card (PDF)'}
                    </button>
                  </div>

                  {/* Guardian & School Calendar Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">
                        {lms ? `Class Announcements (${dashboard.classLevel.code})` : 'Student & Guardian Record'}
                      </h2>
                      {lms ? (
                        lms.announcements.length === 0 ? (
                          <p className="text-xs text-slate-500">No announcements posted for your class yet.</p>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {lms.announcements.map((a) => (
                              <div key={a.id} className="py-3.5 space-y-1">
                                <div className="text-xs text-slate-500">
                                  {a.authorName} · <span className="font-mono">{formatDateShort(a.createdAt)}</span>
                                </div>
                                <div className="text-sm font-bold text-slate-900">{a.title}</div>
                                <p className="text-xs text-slate-600 leading-relaxed">{a.body}</p>
                              </div>
                            ))}
                          </div>
                        )
                      ) : (
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div>
                            <dt className="text-slate-500">Student Name</dt>
                            <dd className="font-semibold text-slate-900 mt-0.5">{student.fullName}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Guardian</dt>
                            <dd className="font-semibold text-slate-900 mt-0.5">{student.guardianName}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Guardian Email</dt>
                            <dd className="font-mono text-slate-700 mt-0.5">{student.guardianEmail}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Guardian Phone</dt>
                            <dd className="font-mono text-slate-700 mt-0.5">{student.guardianPhone}</dd>
                          </div>
                        </dl>
                      )}
                    </div>

                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-blue-800" />
                        Upcoming School Calendar
                      </h2>
                      <div className="divide-y divide-slate-100 text-xs">
                        {dashboard.calendarItems.slice(0, 4).map((cal) => (
                          <div key={cal.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div>
                              <div className="font-medium text-slate-900">{cal.title}</div>
                              <div className="text-slate-500">{cal.term}</div>
                            </div>
                            <span className="font-mono text-blue-900 whitespace-nowrap tabular-nums">
                              {formatDateShort(cal.date)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBJECTS & DIGITAL CURRICULUM LIBRARY (SERVER-GATED) */}
              {tab === 'courses' &&
                (!lms ? (
                  renderLockedGate()
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-4 space-y-3">
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                        <h2 className="text-sm font-bold text-slate-900">
                          Enrolled {dashboard.classLevel.code} Subjects
                        </h2>
                        <div className="space-y-1.5">
                          {lms.subjects.map((sub) => {
                            const subRes = lms.resources.filter((r) => r.subjectId === sub.id);
                            const doneCount = subRes.filter((r) => lms.completedResourceIds.includes(r.id)).length;
                            const pct = subRes.length > 0 ? Math.round((doneCount / subRes.length) * 100) : 0;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  setActiveSubjectId(sub.id);
                                  setActiveResourceId('');
                                }}
                                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                                  activeSubject?.id === sub.id
                                    ? 'bg-blue-50/70 border-blue-800'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="font-semibold text-xs text-slate-900">{sub.title}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                                  <span>{sub.teacherName || 'SNCL Facilitator'}</span>
                                  <span className="font-mono tabular-nums">{pct}%</span>
                                </div>
                                <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className="h-full bg-blue-800 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                        <h3 className="text-xs font-bold text-slate-900">
                          Authorized Classmates ({dashboard.classLevel.code})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Class isolation active: only learners enrolled in {dashboard.classLevel.code} are listed.
                        </p>
                        <ul className="text-xs text-slate-700 space-y-1">
                          {lms.classmates.map((m) => (
                            <li key={m.studentIdCode} className="flex items-center justify-between">
                              <span>{m.displayName}</span>
                              <span className="font-mono text-[11px] text-slate-400">{m.studentIdCode}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {activeSubject && (
                      <div className="lg:col-span-8 space-y-6">
                        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                          <div className="text-xs text-slate-500">
                            {activeSubject.code} · {activeSubject.nerdcSource}
                          </div>
                          <h2 className="text-xl font-bold text-slate-950">{activeSubject.title}</h2>
                          <p className="text-sm text-slate-600 leading-relaxed">{activeSubject.overview}</p>
                          <div className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                            <strong>Assessment Policy:</strong> {activeSubject.assessmentCriteria}
                          </div>
                        </div>

                        {/* Lesson Resources Selector & Reader */}
                        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-sm font-bold text-slate-900">Digital Learning Materials &amp; Notes</h3>
                            <span className="text-xs text-slate-500 font-mono tabular-nums">
                              {subjectResources.length} published units
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {subjectResources.map((res) => {
                              const completed = lms.completedResourceIds.includes(res.id);
                              return (
                                <button
                                  key={res.id}
                                  type="button"
                                  onClick={() => setActiveResourceId(res.id)}
                                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                                    activeResource?.id === res.id
                                      ? 'bg-blue-800 text-white border-blue-800'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  Week {res.weekNumber}: {res.title.slice(0, 34)}
                                  {completed ? ' ✓' : ''}
                                </button>
                              );
                            })}
                          </div>

                          {activeResource ? (
                            <div className="pt-4 border-t border-slate-200 space-y-4">
                              <div className="flex flex-wrap items-start justify-between gap-4">
                                <div>
                                  <div className="text-xs text-slate-500">
                                    {activeResource.term} · Week {activeResource.weekNumber} ·{' '}
                                    {humanizeStatus(activeResource.resourceType)} · {activeResource.versionLabel}
                                  </div>
                                  <h4 className="text-lg font-bold text-slate-950 mt-0.5">{activeResource.title}</h4>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Source: {activeResource.sourceAttribution}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleMarkResourceComplete(activeResource.id)}
                                  disabled={lms.completedResourceIds.includes(activeResource.id)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-emerald-100 disabled:text-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {lms.completedResourceIds.includes(activeResource.id)
                                    ? 'Completed'
                                    : 'Mark Lesson Complete'}
                                </button>
                              </div>

                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 text-sm text-slate-800 leading-relaxed whitespace-pre-line font-sans">
                                {activeResource.content}
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">No published resources for this subject yet.</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

              {/* LIVE GOOGLE MEET LESSONS (SERVER-GATED) */}
              {tab === 'live_classes' &&
                (!lms ? (
                  renderLockedGate()
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-slate-950">
                        Live Google Meet Schedule — {dashboard.classLevel.name}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Only live lessons scheduled for your enrolled class are visible here.
                      </p>
                    </div>
                    {lms.liveLessons.length === 0 ? (
                      <p className="text-sm text-slate-500">No upcoming live lessons scheduled yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {lms.liveLessons.map((lesson) => (
                          <div
                            key={lesson.id}
                            className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="text-xs text-slate-500">
                                {lesson.subjectTitle} · {lesson.teacherName} ·{' '}
                                <span className="font-mono tabular-nums">{formatDateTime(lesson.scheduledStart)}</span> (
                                {lesson.durationMinutes} min)
                              </div>
                              <h3 className="text-base font-bold text-slate-900">{lesson.title}</h3>
                              <p className="text-xs text-slate-600">{lesson.description}</p>
                            </div>
                            <a
                              href={lesson.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
                            >
                              Join Google Meet
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

              {/* ASSIGNMENTS & AUTO-GRADED QUIZZES (SERVER-GATED) */}
              {tab === 'assessments' &&
                (!lms ? (
                  renderLockedGate()
                ) : (
                  <div className="space-y-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <h2 className="text-lg font-bold text-slate-950">Assignments, Quizzes &amp; Examinations</h2>
                      {lms.assessments.length === 0 ? (
                        <p className="text-sm text-slate-500">No active assessments for your class.</p>
                      ) : (
                        <div className="divide-y divide-slate-200">
                          {lms.assessments.map((asm) => {
                            const existingSub = lms.submissions.find((s) => s.assessmentId === asm.id);
                            const isOpen = activeAssessmentId === asm.id;
                            return (
                              <div key={asm.id} className="py-5 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                  <div className="space-y-1">
                                    <div className="text-xs text-slate-500">
                                      {asm.subjectTitle} · {humanizeStatus(asm.assessmentType)} · Max{' '}
                                      <span className="font-mono tabular-nums">{asm.maxScore}</span> marks · Due{' '}
                                      <span className="font-mono tabular-nums">{formatDateShort(asm.dueDate)}</span>
                                    </div>
                                    <h3 className="text-base font-bold text-slate-900">{asm.title}</h3>
                                    <p className="text-xs text-slate-600 leading-relaxed">{asm.instructions}</p>
                                  </div>
                                  {existingSub ? (
                                    <div className="text-right shrink-0">
                                      <div className="text-xs font-semibold text-emerald-700">
                                        {humanizeStatus(existingSub.status)}
                                      </div>
                                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                        {existingSub.score !== null ? `${existingSub.score} / ${asm.maxScore}` : 'Awaiting Grading'}
                                      </div>
                                      {existingSub.feedback && (
                                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs">{existingSub.feedback}</div>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveAssessmentId(isOpen ? '' : asm.id);
                                        setQuizAnswers(new Array(asm.questions.length).fill(-1));
                                        setWrittenAnswer('');
                                      }}
                                      className="px-4 py-2 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      {isOpen ? 'Close' : asm.questions.length > 0 ? 'Start Quiz' : 'Write Submission'}
                                    </button>
                                  )}
                                </div>

                                {isOpen && !existingSub && (
                                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
                                    {asm.questions.length > 0 ? (
                                      <div className="space-y-4">
                                        {asm.questions.map((q, qIdx) => (
                                          <div key={q.id} className="space-y-2">
                                            <div className="text-sm font-semibold text-slate-900">
                                              {qIdx + 1}. {q.prompt}{' '}
                                              <span className="text-xs font-mono text-slate-500">({q.marks} marks)</span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                              {q.options.map((opt, oIdx) => (
                                                <label
                                                  key={opt}
                                                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer ${
                                                    quizAnswers[qIdx] === oIdx
                                                      ? 'bg-blue-50 border-blue-800 text-blue-950 font-semibold'
                                                      : 'bg-white border-slate-200 text-slate-700'
                                                  }`}
                                                >
                                                  <input
                                                    type="radio"
                                                    name={`q-${q.id}`}
                                                    checked={quizAnswers[qIdx] === oIdx}
                                                    onChange={() => {
                                                      const next = [...quizAnswers];
                                                      next[qIdx] = oIdx;
                                                      setQuizAnswers(next);
                                                    }}
                                                  />
                                                  <span>{opt}</span>
                                                </label>
                                              ))}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <textarea
                                        rows={6}
                                        value={writtenAnswer}
                                        onChange={(e) => setWrittenAnswer(e.target.value)}
                                        placeholder="Type your full written assignment response here..."
                                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                                      />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleSubmitAssessment(asm)}
                                      className="px-5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                                    >
                                      Submit for Marking
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

              {/* RESULTS & OFFICIAL DOCUMENTS */}
              {tab === 'results' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-lg font-bold text-slate-950">Released Term Results</h2>
                    {dashboard.results.length === 0 ? (
                      <p className="text-xs text-slate-500">No term results have been released for your account yet.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">Subject</th>
                              <th className="py-2.5 px-3 font-semibold">Term / Session</th>
                              <th className="py-2.5 px-3 font-semibold text-right">CA (40)</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Exam (60)</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                              <th className="py-2.5 px-3 font-semibold">Grade</th>
                              <th className="py-2.5 px-3 font-semibold">Teacher Comment</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dashboard.results.map((r) => (
                              <tr key={r.id}>
                                <td className="py-2.5 px-3 font-semibold text-slate-900">{r.subjectTitle}</td>
                                <td className="py-2.5 px-3 text-slate-600">
                                  {r.term} · {r.academicSession}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.caScore}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.examScore}</td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-950 tabular-nums">
                                  {r.totalScore}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-bold text-purple-900">
                                  {r.grade} ({r.remark})
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">{r.teacherComment}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold text-slate-950">Approved Official School Documents</h2>
                      <button
                        type="button"
                        disabled={loadingIdCard || !student.registrationFeeVerified}
                        onClick={handleOpenIdCard}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2557] hover:bg-blue-950 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        <IdCard className="w-4 h-4" />
                        {loadingIdCard ? 'Loading...' : 'Student ID Card (CR80 PDF)'}
                      </button>
                    </div>
                    {dashboard.documents.length === 0 ? (
                      <p className="text-xs text-slate-500">No approved documents available yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {dashboard.documents.map((doc) => (
                          <div key={doc.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="text-sm font-bold text-slate-900">{doc.title}</div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                {doc.documentNumber} · Verify: {doc.verificationCode} · Issued{' '}
                                {formatDateShort(doc.issuedAt)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="px-3.5 py-2 text-xs font-semibold text-blue-900 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                            >
                              View / Print PDF
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TUITION & PAYMENTS TAB */}
              {tab === 'tuition' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-slate-950">Submit Term Tuition Payment Evidence</h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Transfer your tuition to the official school account and submit your transfer reference below. Learning access unlocks once our Finance Officer verifies settlement.
                      </p>
                    </div>
                    <form onSubmit={handleSubmitTuition} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Transfer / Receipt Reference *
                          </label>
                          <input
                            type="text"
                            required
                            value={tuitionRef}
                            onChange={(e) => setTuitionRef(e.target.value)}
                            placeholder="e.g., TUIT-2026-99301"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid (NGN) *</label>
                          <input
                            type="number"
                            required
                            min={1000}
                            value={tuitionAmount}
                            onChange={(e) => setTuitionAmount(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                        <select
                          value={tuitionMethod}
                          onChange={(e) => setTuitionMethod(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Bank Transfer (Manual Verification)">Bank Transfer (Manual Verification)</option>
                          <option value="SAR International Remittance">SAR International Remittance</option>
                          <option value="Bank Teller Deposit">Bank Teller Deposit</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Attach Transfer Receipt (PDF, PNG, JPEG — max 2 MB)
                        </label>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              setTuitionUpload(await readFileAsBase64(f));
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Invalid file');
                            }
                          }}
                          className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Submit Tuition Evidence for Finance Verification
                      </button>
                    </form>

                    <div className="pt-5 border-t border-slate-200 space-y-2">
                      <h3 className="text-sm font-bold text-slate-900">Your Tuition Payment Ledger</h3>
                      {dashboard.payments.length === 0 ? (
                        <p className="text-xs text-slate-500">No tuition payments submitted yet.</p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                              <tr>
                                <th className="py-2 px-3">Ref</th>
                                <th className="py-2 px-3 text-right">Amount</th>
                                <th className="py-2 px-3">Status</th>
                                <th className="py-2 px-3">Receipt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {dashboard.payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-2 px-3 font-mono">{p.referenceCode}</td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatNgn(p.amountNgn)}</td>
                                  <td className="py-2 px-3 font-medium">{humanizeStatus(p.status)}</td>
                                  <td className="py-2 px-3 font-mono">{p.receiptNumber || 'Pending'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
                    <h3 className="text-sm font-bold text-slate-900">Term Invoice Summary</h3>
                    <dl className="space-y-2.5">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Term Tuition ({dashboard.classLevel.code})</dt>
                        <dd className="font-mono font-semibold tabular-nums">{formatNgn(student.tuitionFeeNgn)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Approved Discount / Scholarship</dt>
                        <dd className="font-mono text-emerald-700 tabular-nums">-{formatNgn(student.discountNgn)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Verified Payments</dt>
                        <dd className="font-mono text-blue-900 tabular-nums">{formatNgn(student.paidNgn)}</dd>
                      </div>
                      <div className="flex justify-between pt-2.5 border-t border-slate-200 text-sm">
                        <dt className="font-bold text-slate-900">Outstanding Balance</dt>
                        <dd className="font-mono font-bold text-purple-900 tabular-nums">
                          {formatNgn(dashboard.outstandingBalanceNgn)}
                        </dd>
                      </div>
                    </dl>
                    <div className="pt-4 border-t border-slate-200 space-y-1 text-slate-600">
                      <div className="font-semibold text-slate-900">Official School Bank Details</div>
                      <div>{dashboard.bankDetails.bankAccountName}</div>
                      <div>{dashboard.bankDetails.bankName}</div>
                      <div className="font-mono font-semibold text-blue-950">
                        {dashboard.bankDetails.bankAccountNumber}
                      </div>
                    </div>
                  </aside>
                </div>
              )}

              {/* CLASS DISCUSSION FORUM (SERVER-GATED) */}
              {tab === 'forum' &&
                (!lms ? (
                  renderLockedGate()
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <h2 className="text-lg font-bold text-slate-950">
                      {dashboard.classLevel.code} Class Discussion Forum
                    </h2>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                      {lms.forumPosts.map((p) => (
                        <div key={p.id} className="py-3.5 space-y-1">
                          <div className="text-xs text-slate-500">
                            <span className="font-semibold text-slate-900">{p.authorName}</span> ({humanizeStatus(p.authorRole)}) ·{' '}
                            <span className="font-mono">{formatDateTime(p.createdAt)}</span>
                          </div>
                          <p className="text-sm text-slate-700">{p.message}</p>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handlePostForum} className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row gap-3">
                        <select
                          value={forumSubjectId}
                          onChange={(e) => setForumSubjectId(e.target.value)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {lms.subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={forumMsg}
                          onChange={(e) => setForumMsg(e.target.value)}
                          placeholder="Ask a question or contribute to your class discussion..."
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Post Message
                        </button>
                      </div>
                    </form>
                  </div>
                ))}

              {/* SUPPORT & HELP DESK */}
              {tab === 'support' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Submit a Help / Guardian Support Request</h2>
                    <form onSubmit={handleCreateTicket} className="space-y-3">
                      <input
                        type="text"
                        required
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        placeholder="Subject (e.g., Timetable clarification or fee inquiry)"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={4}
                        required
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        placeholder="Describe how our Riyadh or Kano student support desk can assist..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Submit Request
                      </button>
                    </form>
                  </div>
                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Your Support History</h2>
                    {dashboard.supportTickets.length === 0 ? (
                      <p className="text-xs text-slate-500">No support tickets logged yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 text-xs">
                        {dashboard.supportTickets.map((t) => (
                          <div key={t.id} className="py-3 space-y-1">
                            <div className="flex justify-between font-semibold text-slate-900">
                              <span>{t.subject}</span>
                              <span className="text-blue-800">{humanizeStatus(t.status)}</span>
                            </div>
                            <p className="text-slate-600">{t.message}</p>
                            {t.reply && (
                              <p className="text-emerald-800 pt-1">
                                <strong>School Reply:</strong> {t.reply}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {tab === 'cloud_notes' && <CloudNotesPanel />}
            </>
          )}
        </main>
      </div>

      <PrintableDocumentModal document={previewDoc} cms={cms} onClose={() => setPreviewDoc(null)} />
      <IdCardModal
        card={idCard}
        userIdForPhotoUpload={user.id}
        canUploadPhoto={!student?.hasPassportPhoto}
        onPhotoUpdated={() => {
          loadData();
        }}
        onClose={() => setIdCard(null)}
      />
    </div>
  );
};
