import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  CreditCard,
  Download,
  FileBadge,
  Globe,
  IdCard,
  LayoutDashboard,
  LogOut,
  Search,
  Shield,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest, formatDateShort, formatDateTime, formatNgn, humanizeStatus, readPassportPhotoAsBase64 } from '../lib/api';
import type {
  AcademicResult,
  AdmissionApplication,
  AuditLogEntry,
  ClassLevel,
  CmsContent,
  CurriculumResource,
  EmailNotificationLog,
  IdCardPayload,
  JobVacancy,
  LiveLesson,
  OfficialDocument,
  PaymentRecord,
  SafeUser,
  StaffInvitation,
  StudentProfile,
  Subject,
  SupportTicket,
  UserRole,
  VacancyApplication,
} from '../shared/types';
import { IdCardModal } from './IdCardModal';
import { PrintableDocumentModal } from './PrintableDocumentModal';

interface AdminPortalProps {
  user: SafeUser;
  onCmsUpdated: (cms: CmsContent) => void;
  onLogout: () => void;
}

interface AdminOverviewData {
  kpis: {
    totalApplicants: number;
    awaitingReview: number;
    approvedApplications: number;
    rejectedApplications: number;
    enrolledStudents: number;
    learningEnabledStudents: number;
    paymentsAwaitingVerification: number;
    verifiedRevenueNgn: number;
    outstandingTuitionNgn: number;
    staffCount: number;
    activeClasses: number;
    publishedResources: number;
    scheduledLiveLessons: number;
    documentsAwaitingApproval: number;
  };
  capabilities: {
    isSA: boolean;
    canAdmissions: boolean;
    canFinance: boolean;
    canAcademics: boolean;
    canCms: boolean;
  };
  applications: AdmissionApplication[];
  payments: PaymentRecord[];
  students: StudentProfile[];
  classLevels: ClassLevel[];
  subjects: Subject[];
  resources: CurriculumResource[];
  liveLessons: LiveLesson[];
  results: AcademicResult[];
  documents: OfficialDocument[];
  supportTickets: SupportTicket[];
  users: SafeUser[];
  invitations: StaffInvitation[];
  emailLogs: EmailNotificationLog[];
  auditLogs: AuditLogEntry[];
  cms: CmsContent;
}

type AdminTab =
  | 'overview'
  | 'admissions'
  | 'finance'
  | 'students'
  | 'curriculum'
  | 'vacancies'
  | 'documents'
  | 'cms'
  | 'governance';

export const AdminPortal: React.FC<AdminPortalProps> = ({ user, onCmsUpdated, onLogout }) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Search & filters
  const [appQuery, setAppQuery] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('all');
  const [selectedAppId, setSelectedAppId] = useState('');
  const [appNote, setAppNote] = useState('');

  // Finance filters & notes
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<'all' | 'registration_fee' | 'tuition_fee'>('all');
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});

  // Document generator
  const [docForm, setDocForm] = useState({
    studentId: '',
    documentType: 'term_report_card',
    title: '',
    summaryText: '',
  });
  // Document & ID Card modal state
  const [previewDoc, setPreviewDoc] = useState<OfficialDocument | null>(null);
  const [idCardModal, setIdCardModal] = useState<{
    card: IdCardPayload | null;
    userIdForPhotoUpload?: string;
    canUploadPhoto?: boolean;
  } | null>(null);
  const [loadingIdCard, setLoadingIdCard] = useState(false);

  // CMS form
  const [cmsDraft, setCmsDraft] = useState<CmsContent | null>(null);

  // Staff Invitation form
  const [inviteForm, setInviteForm] = useState<{
    email: string;
    fullName: string;
    role: UserRole;
    staffPosition: string;
    department: string;
    phone: string;
    assignedClassIds: string;
  }>({
    email: '',
    fullName: '',
    role: 'teacher',
    staffPosition: 'Subject Teacher',
    department: 'Academics & Teaching',
    phone: '',
    assignedClassIds: 'JSS1,JSS2',
  });
  const [invitePhoto, setInvitePhoto] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);

  // Direct Staff Creation form (Super Admin / School Admin)
  const [staffForm, setStaffForm] = useState<{
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    staffPosition: string;
    department: string;
    phone: string;
    assignedClassIds: string;
  }>({
    fullName: '',
    email: '',
    password: '',
    role: 'teacher',
    staffPosition: '',
    department: 'Academics & Teaching',
    phone: '',
    assignedClassIds: '',
  });
  const [staffPhoto, setStaffPhoto] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Curriculum resource quick add
  const [currClassFilter, setCurrClassFilter] = useState('JSS2');
  const [newResForm, setNewResForm] = useState({
    classLevelId: 'JSS2',
    subjectId: 'JSS2-MTH',
    title: '',
    weekNumber: '3',
    resourceType: 'lesson_note',
    content: '',
  });

  // Class tuition edits
  const [tuitionEdits, setTuitionEdits] = useState<Record<string, string>>({});

  // Vacancies & Recruitment state
  const [vacancies, setVacancies] = useState<JobVacancy[]>([]);
  const [vacancyApps, setVacancyApps] = useState<VacancyApplication[]>([]);
  const [vacForm, setVacForm] = useState({
    title: '',
    department: 'Primary' as JobVacancy['department'],
    employmentType: 'Full-Time Remote' as JobVacancy['employmentType'],
    location: 'Remote (Saudi Arabia / Africa / Arab Nations)',
    subjects: '',
    languagesRequired: 'English (Arabic an advantage)',
    compensationRange: 'Competitive monthly stipend',
    deadline: '2027-02-28',
    summary: '',
    requirements: '',
  });
  const [vacReviewNotes, setVacReviewNotes] = useState<Record<string, string>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AdminOverviewData>('/api/admin/overview');
      setData(res);
      setCmsDraft(res.cms);
      if (res.students.length > 0 && !docForm.studentId) {
        setDocForm((p) => ({ ...p, studentId: res.students[0].id }));
      }
      if (res.applications.length > 0 && !selectedAppId) {
        setSelectedAppId(res.applications[0].id);
      }
      if (res.capabilities.isSA || res.capabilities.canAcademics) {
        try {
          const vacRes = await apiRequest<{ vacancies: JobVacancy[]; vacancyApplications: VacancyApplication[] }>(
            '/api/admin/vacancies'
          );
          setVacancies(vacRes.vacancies);
          setVacancyApps(vacRes.vacancyApplications);
        } catch {
          // Ignore if role lacks vacancy access
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load administrative portal.');
    } finally {
      setLoading(false);
    }
  }, [docForm.studentId, selectedAppId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleApplicationAction = async (appId: string, status?: string) => {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ application: AdmissionApplication }>(`/api/admin/applications/${appId}`, {
        method: 'PATCH',
        body: { status, note: appNote },
      });
      setAppNote('');
      setNotice(
        status === 'approved' && res.application.studentIdCode
          ? `Application approved! Issued Student ID ${res.application.studentIdCode} and activation token ${res.application.activationToken}. Learning access remains locked until tuition is verified.`
          : `Application ${res.application.referenceNumber} updated.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Application update failed.');
    }
  };

  const handlePaymentDecision = async (paymentId: string, decision: 'verified' | 'rejected' | 'reversed') => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/payments/${paymentId}`, {
        method: 'PATCH',
        body: { decision, reviewNotes: paymentNotes[paymentId] || '' },
      });
      setNotice(`Payment marked "${decision}". Audit trail and linked student/applicant records updated.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment update failed.');
    }
  };

  const handleScholarshipUnlock = async (studentId: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/students/${studentId}/finance`, {
        method: 'PATCH',
        body: {
          approveScholarshipOrInstalment: true,
          scholarshipNote: 'Approved scholarship / instalment clearance by Finance',
        },
      });
      setNotice('Approved scholarship/instalment clearance and unlocked student learning access.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Finance adjustment failed.');
    }
  };

  const handleGenerateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ document: OfficialDocument }>('/api/admin/documents/generate', {
        method: 'POST',
        body: docForm,
      });
      setDocForm((p) => ({ ...p, title: '', summaryText: '' }));
      setNotice(`Generated ${res.document.documentNumber} (${humanizeStatus(res.document.status)}).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document generation failed.');
    }
  };

  const handleDocumentApproval = async (docId: string, status: 'approved' | 'revoked') => {
    try {
      await apiRequest(`/api/admin/documents/${docId}/approve`, { method: 'PATCH', body: { status } });
      setNotice(`Document ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document status update failed.');
    }
  };

  const handleReleaseResult = async (resultId: string, status: 'approved' | 'released') => {
    try {
      await apiRequest(`/api/admin/results/${resultId}/status`, { method: 'PATCH', body: { status } });
      setNotice(`Academic result set to "${status}".`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update result.');
    }
  };

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmsDraft) return;
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ cms: CmsContent }>('/api/admin/cms', {
        method: 'PUT',
        body: cmsDraft,
      });
      onCmsUpdated(res.cms);
      setNotice('Public school website content updated and published immediately.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CMS save failed.');
    }
  };

  const handleOpenMyIdCard = async () => {
    setError('');
    setNotice('');
    setLoadingIdCard(true);
    try {
      const res = await apiRequest<{ idCard: IdCardPayload }>('/api/id-card/me');
      setIdCardModal({ card: res.idCard, userIdForPhotoUpload: user.id, canUploadPhoto: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Staff ID Card.');
    } finally {
      setLoadingIdCard(false);
    }
  };

  const handleOpenStudentIdCard = async (student: StudentProfile) => {
    setError('');
    setNotice('');
    setLoadingIdCard(true);
    try {
      const res = await apiRequest<{ idCard: IdCardPayload }>(`/api/admin/students/${student.id}/id-card`);
      setIdCardModal({ card: res.idCard, userIdForPhotoUpload: student.userId, canUploadPhoto: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Student ID Card is not yet available.');
    } finally {
      setLoadingIdCard(false);
    }
  };

  const handleOpenUserIdCard = async (u: SafeUser) => {
    setError('');
    setNotice('');
    setLoadingIdCard(true);
    try {
      const res = await apiRequest<{ idCard: IdCardPayload }>(`/api/admin/users/${u.id}/id-card`);
      setIdCardModal({ card: res.idCard, userIdForPhotoUpload: u.id, canUploadPhoto: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Staff ID Card.');
    } finally {
      setLoadingIdCard(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ invitation: StaffInvitation }>('/api/admin/invitations', {
        method: 'POST',
        body: {
          email: inviteForm.email,
          fullName: inviteForm.fullName,
          role: inviteForm.role,
          staffPosition: inviteForm.staffPosition,
          department: inviteForm.department,
          phone: inviteForm.phone,
          passportPhoto: invitePhoto || undefined,
          assignedClassIds: inviteForm.assignedClassIds
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        },
      });
      setInviteForm({
        email: '',
        fullName: '',
        role: 'teacher',
        staffPosition: 'Subject Teacher',
        department: 'Academics & Teaching',
        phone: '',
        assignedClassIds: 'JSS1,JSS2',
      });
      setInvitePhoto(null);
      setNotice(
        `Expiring staff invitation issued for ${res.invitation.email}. Activation token: ${res.invitation.token}`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue invitation.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!staffPhoto) {
      setError('A passport photograph (PNG or JPEG, max 2 MB) is compulsory when adding a staff member.');
      return;
    }
    setCreatingStaff(true);
    try {
      const res = await apiRequest<{ user: SafeUser; staffIdCard: IdCardPayload }>('/api/admin/staff', {
        method: 'POST',
        body: {
          fullName: staffForm.fullName,
          email: staffForm.email,
          password: staffForm.password,
          role: staffForm.role,
          staffPosition: staffForm.staffPosition,
          department: staffForm.department,
          phone: staffForm.phone,
          assignedClassIds: staffForm.assignedClassIds
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
          passportPhoto: staffPhoto,
        },
      });
      setStaffForm({
        fullName: '',
        email: '',
        password: '',
        role: 'teacher',
        staffPosition: '',
        department: 'Academics & Teaching',
        phone: '',
        assignedClassIds: '',
      });
      setStaffPhoto(null);
      setNotice(
        `Staff member added: ${res.user.fullName} — ID ${res.user.staffIdCode} (${res.user.staffPosition}). Staff ID Card PDF is ready.`
      );
      setIdCardModal({ card: res.staffIdCard, userIdForPhotoUpload: res.user.id, canUploadPhoto: true });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add staff member.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleUpdateUser = async (userId: string, payload: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/admin/users/${userId}`, { method: 'PATCH', body: payload });
      setNotice('Account governance action applied and logged.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account update failed.');
    }
  };

  const handleSaveClassTuition = async (levelId: string) => {
    const val = tuitionEdits[levelId];
    if (!val) return;
    try {
      await apiRequest(`/api/admin/class-levels/${levelId}`, {
        method: 'PUT',
        body: { termTuitionNgn: Number(val) },
      });
      setNotice(`Updated term tuition for ${levelId}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update tuition.');
    }
  };

  const handleAddCurriculumResource = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/teacher/resources', {
        method: 'POST',
        body: { ...newResForm, weekNumber: Number(newResForm.weekNumber) },
      });
      setNewResForm((p) => ({ ...p, title: '', content: '' }));
      setNotice('Curriculum resource added to the digital library.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add curriculum resource.');
    }
  };

  const handlePublishVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/vacancies', {
        method: 'POST',
        body: {
          ...vacForm,
          subjects: vacForm.subjects
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          requirements: vacForm.requirements
            .split('\n')
            .map((r) => r.trim())
            .filter(Boolean),
        },
      });
      setVacForm((p) => ({ ...p, title: '', subjects: '', summary: '', requirements: '' }));
      setNotice('Vacancy published live on the Teacher & Staff Careers Portal.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish vacancy.');
    }
  };

  const handleToggleVacancyStatus = async (vac: JobVacancy) => {
    try {
      const nextStatus = vac.status === 'open' ? 'closed' : 'open';
      await apiRequest(`/api/admin/vacancies/${vac.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(`Vacancy "${vac.title}" marked ${nextStatus}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update vacancy status.');
    }
  };

  const handleUpdateVacancyApp = async (appId: string, status: VacancyApplication['status']) => {
    try {
      await apiRequest(`/api/admin/vacancy-applications/${appId}`, {
        method: 'PATCH',
        body: { status, reviewNote: vacReviewNotes[appId] || '' },
      });
      setNotice(`Candidate application updated to "${humanizeStatus(status)}".`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update candidate application.');
    }
  };

  const handleExportPaymentsCsv = () => {
    if (!data) return;
    const headers = ['ID', 'Type', 'Reference', 'Payer', 'Email', 'Amount_NGN', 'Status', 'Receipt', 'Created'];
    const rows = data.payments.map((p) => [
      p.id,
      p.paymentType,
      p.referenceCode,
      `"${p.payerName.replace(/"/g, '""')}"`,
      p.payerEmail,
      String(p.amountNgn),
      p.status,
      p.receiptNumber || '',
      p.createdAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sncl-academy-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const caps = data?.capabilities;

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'overview', label: 'Executive Overview', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
    { id: 'admissions', label: 'Admissions Queue', icon: <UserPlus className="w-4 h-4" />, visible: Boolean(caps?.canAdmissions) },
    { id: 'finance', label: 'Finance & Payments', icon: <CreditCard className="w-4 h-4" />, visible: Boolean(caps?.canFinance) },
    { id: 'students', label: 'Students & 15 Levels', icon: <Users className="w-4 h-4" />, visible: true },
    { id: 'curriculum', label: 'Curriculum & Meet', icon: <BookOpen className="w-4 h-4" />, visible: Boolean(caps?.canAcademics) },
    { id: 'vacancies', label: 'Vacancies & Hiring', icon: <Briefcase className="w-4 h-4" />, visible: Boolean(caps?.isSA || caps?.canAcademics) },
    { id: 'documents', label: 'Documents & Certs', icon: <FileBadge className="w-4 h-4" />, visible: Boolean(caps?.canAcademics || caps?.canFinance) },
    { id: 'cms', label: 'Website CMS', icon: <Globe className="w-4 h-4" />, visible: Boolean(caps?.canCms) },
    { id: 'governance', label: 'Super Admin & Audit', icon: <Shield className="w-4 h-4" />, visible: Boolean(caps?.isSA) },
  ];

  const filteredApplications =
    data?.applications.filter((a) => {
      const matchesStatus = appStatusFilter === 'all' || a.status === appStatusFilter;
      const q = appQuery.trim().toLowerCase();
      const matchesQ =
        !q ||
        a.applicantFullName.toLowerCase().includes(q) ||
        a.referenceNumber.toLowerCase().includes(q) ||
        a.guardianEmail.toLowerCase().includes(q);
      return matchesStatus && matchesQ;
    }) || [];

  const activeApp = data?.applications.find((a) => a.id === selectedAppId) || filteredApplications[0] || null;
  const filteredPayments =
    data?.payments.filter((p) => paymentTypeFilter === 'all' || p.paymentType === paymentTypeFilter) || [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-3">
          <img
            src="/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png"
            alt="SNCL ACADEMY Logo"
            className="w-9 h-9 object-contain shrink-0 bg-white rounded-md p-0.5"
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-white truncate">SNCL ACADEMY</div>
            <div className="text-[11px] text-slate-400">{humanizeStatus(user.role)} Portal</div>
          </div>
        </div>
        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems
            .filter((i) => i.visible)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  setNotice('');
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-blue-800 text-white font-semibold'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
        </nav>
        <div className="hidden lg:block mt-auto p-4 border-t border-slate-800 text-xs space-y-2">
          <div className="font-semibold text-white truncate">{user.fullName}</div>
          {user.staffIdCode && (
            <div className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">{user.staffIdCode}</div>
          )}
          {user.staffPosition && (
            <div className="text-[11px] text-slate-300 truncate">{user.staffPosition}</div>
          )}
          <div className="font-mono text-[11px] text-slate-400 truncate">{user.email}</div>
          <button
            type="button"
            disabled={loadingIdCard}
            onClick={handleOpenMyIdCard}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-lg cursor-pointer mt-1"
          >
            <IdCard className="w-3.5 h-3.5" />
            {loadingIdCard ? 'Loading ID...' : 'My Staff ID Card (PDF)'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white font-medium pt-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Administration / <span className="font-semibold text-slate-900">{humanizeStatus(tab)}</span>
            {data && ` · ${data.cms.currentSession} (${data.cms.currentTerm})`}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </header>

        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">{error}</div>
          )}
          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
              {notice}
            </div>
          )}

          {loading || !data ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading SNCL ACADEMY operational records...
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Applicants', val: String(data.kpis.totalApplicants), sub: `${data.kpis.awaitingReview} awaiting review` },
                      { label: 'Enrolled Students', val: String(data.kpis.enrolledStudents), sub: `${data.kpis.learningEnabledStudents} tuition-cleared` },
                      { label: 'Verified Revenue', val: formatNgn(data.kpis.verifiedRevenueNgn), sub: `${data.kpis.paymentsAwaitingVerification} pending review` },
                      { label: 'Outstanding Tuition', val: formatNgn(data.kpis.outstandingTuitionNgn), sub: `${data.kpis.activeClasses} active levels (KG1–SSS3)` },
                      { label: 'Curriculum Resources', val: String(data.kpis.publishedResources), sub: 'Published NERDC units' },
                      { label: 'Scheduled Google Meet', val: String(data.kpis.scheduledLiveLessons), sub: 'Active virtual lessons' },
                      { label: 'Docs Awaiting Approval', val: String(data.kpis.documentsAwaitingApproval), sub: 'Certificates & ID cards' },
                      { label: 'Authorized Staff', val: String(data.kpis.staffCount), sub: 'Admins, officers & teachers' },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                        <div className="text-xs text-slate-500">{kpi.label}</div>
                        <div className="font-mono text-2xl font-bold text-slate-950 mt-1 tabular-nums">{kpi.val}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
                      </div>
                    ))}
                  </div>

                  {data.auditLogs.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Recent Administrative &amp; Security Activity</h2>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Timestamp</th>
                              <th className="py-2.5 px-3">Actor</th>
                              <th className="py-2.5 px-3">Action</th>
                              <th className="py-2.5 px-3">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.auditLogs.slice(0, 12).map((log) => (
                              <tr key={log.id}>
                                <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDateTime(log.createdAt)}
                                </td>
                                <td className="py-2.5 px-3 font-medium text-slate-900">
                                  {log.actorEmail} ({log.actorRole})
                                </td>
                                <td className="py-2.5 px-3 font-mono text-blue-900">{log.action}</td>
                                <td className="py-2.5 px-3 text-slate-600">{log.details}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ADMISSIONS REVIEW DESK */}
              {tab === 'admissions' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-slate-950">Admissions Applications</h2>
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                          <input
                            type="text"
                            value={appQuery}
                            onChange={(e) => setAppQuery(e.target.value)}
                            placeholder="Search name or ref..."
                            className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                        <select
                          value={appStatusFilter}
                          onChange={(e) => setAppStatusFilter(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="all">All Statuses</option>
                          <option value="awaiting_registration_payment">Awaiting Reg Fee</option>
                          <option value="payment_under_review">Payment Under Review</option>
                          <option value="under_admissions_review">Under Admissions Review</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">Ref</th>
                            <th className="py-2.5 px-3">Applicant</th>
                            <th className="py-2.5 px-3">Class</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredApplications.map((a) => (
                            <tr
                              key={a.id}
                              onClick={() => setSelectedAppId(a.id)}
                              className={`cursor-pointer transition-colors ${
                                activeApp?.id === a.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-2.5 px-3 font-mono">{a.referenceNumber}</td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">{a.applicantFullName}</td>
                              <td className="py-2.5 px-3">{a.intendedClassId}</td>
                              <td className="py-2.5 px-3 font-medium text-purple-900">{humanizeStatus(a.status)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {activeApp && (() => {
                    const regFeeVerified = data.payments.some(
                      (p) =>
                        p.paymentType === 'registration_fee' &&
                        p.applicationId === activeApp.id &&
                        p.status === 'verified' &&
                        p.amountNgn >= data.cms.registrationFeeNgn
                    );
                    return (
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
                      <div className="border-b border-slate-200 pb-3">
                        <div className="font-mono text-slate-500">{activeApp.referenceNumber}</div>
                        <h3 className="text-lg font-bold text-slate-950 mt-0.5">{activeApp.applicantFullName}</h3>
                        <div className="text-purple-900 font-semibold mt-0.5">{humanizeStatus(activeApp.status)}</div>
                      </div>
                      <dl className="grid grid-cols-2 gap-3">
                        <div>
                          <dt className="text-slate-500">Intended Class</dt>
                          <dd className="font-semibold text-slate-900">{activeApp.intendedClassId}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">DOB / Gender</dt>
                          <dd className="text-slate-800">
                            {activeApp.dateOfBirth} · {activeApp.gender}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Guardian</dt>
                          <dd className="font-semibold text-slate-900">
                            {activeApp.guardianName} ({activeApp.guardianRelationship})
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Guardian Contact</dt>
                          <dd className="font-mono text-slate-700">{activeApp.guardianPhone}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Passport Photograph</dt>
                          <dd className={`font-semibold ${activeApp.passportPhotoUploadId ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {activeApp.passportPhotoUploadId ? 'Uploaded & Attached' : 'Legacy (Upload on Portal)'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">₦{data.cms.registrationFeeNgn.toLocaleString()} Reg. Fee</dt>
                          <dd className={`font-semibold ${regFeeVerified ? 'text-emerald-700' : 'text-red-700'}`}>
                            {regFeeVerified ? 'Verified by Finance' : 'Unverified (Gate Locked)'}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Address &amp; Previous School</dt>
                          <dd className="text-slate-800">
                            {activeApp.residentialAddress} · Prev: {activeApp.previousSchool}
                          </dd>
                        </div>
                      </dl>

                      {!regFeeVerified && activeApp.status !== 'approved' && (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-950 leading-relaxed">
                          <strong>Student ID Gate Active:</strong> Approval and Student ID issuance are blocked until Finance/Admin acknowledges the{' '}
                          <span className="font-mono font-semibold">{formatNgn(data.cms.registrationFeeNgn)}</span> registration fee payment.
                        </div>
                      )}

                      {activeApp.studentIdCode && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
                          <div className="font-bold text-emerald-900">
                            Student ID: <span className="font-mono">{activeApp.studentIdCode}</span>
                          </div>
                          {activeApp.activationToken && (
                            <div className="font-mono text-[11px] text-emerald-800 break-all">
                              Activation Token: {activeApp.activationToken}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-2 pt-2 border-t border-slate-200">
                        <label className="block font-semibold text-slate-800">Internal Officer Note</label>
                        <textarea
                          rows={2}
                          value={appNote}
                          onChange={(e) => setAppNote(e.target.value)}
                          placeholder="Add verification remarks or correction request..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!regFeeVerified && activeApp.status !== 'approved'}
                            title={
                              regFeeVerified
                                ? 'Approve application, issue Student ID, and send welcome email'
                                : 'Verify ₦10,000 registration fee in Finance tab first'
                            }
                            onClick={() => handleApplicationAction(activeApp.id, 'approved')}
                            className="px-3.5 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                          >
                            Approve &amp; Issue Student ID
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(activeApp.id, 'additional_info_required')}
                            className="px-3 py-2 font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg cursor-pointer"
                          >
                            Request Info
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplicationAction(activeApp.id, 'rejected')}
                            className="px-3 py-2 font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                    );
                  })()}
                </div>
              )}

              {/* FINANCE & PAYMENTS LEDGER */}
              {tab === 'finance' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-950">Centralized Finance Verification Ledger</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Registration fees (₦10,000) and termly tuition are isolated transactions. Reversals preserve full audit trails.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'registration_fee', label: 'Registration (₦10k)' },
                            { id: 'tuition_fee', label: 'Tuition Fees' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPaymentTypeFilter(f.id)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                              paymentTypeFilter === f.id ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleExportPaymentsCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Type / Link</th>
                          <th className="py-2.5 px-3">Transfer Ref</th>
                          <th className="py-2.5 px-3">Payer</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 px-3">Status / Receipt</th>
                          <th className="py-2.5 px-3">Verification Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900">{humanizeStatus(p.paymentType)}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {p.applicationRef || p.studentIdCode}
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono">{p.referenceCode}</td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-slate-900">{p.payerName}</div>
                              <div className="text-[11px] text-slate-500">{p.paymentMethod}</div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-blue-950 tabular-nums">
                              {formatNgn(p.amountNgn)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900">{humanizeStatus(p.status)}</div>
                              <div className="font-mono text-[11px] text-slate-500">{p.receiptNumber || '—'}</div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex flex-col gap-1.5 min-w-[220px]">
                                <input
                                  type="text"
                                  value={paymentNotes[p.id] || ''}
                                  onChange={(e) => setPaymentNotes({ ...paymentNotes, [p.id]: e.target.value })}
                                  placeholder="Verification or reversal reason"
                                  className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                                />
                                <div className="flex gap-1.5">
                                  {p.status !== 'verified' && (
                                    <button
                                      type="button"
                                      onClick={() => handlePaymentDecision(p.id, 'verified')}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                                    >
                                      Verify
                                    </button>
                                  )}
                                  {p.status === 'under_review' && (
                                    <button
                                      type="button"
                                      onClick={() => handlePaymentDecision(p.id, 'rejected')}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-red-800 bg-red-50 border border-red-200 rounded cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  )}
                                  {p.status === 'verified' && (
                                    <button
                                      type="button"
                                      onClick={() => handlePaymentDecision(p.id, 'reversed')}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-amber-100 rounded cursor-pointer"
                                    >
                                      Reverse
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* STUDENTS & 15 CLASS LEVELS */}
              {tab === 'students' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Enrolled Students &amp; Learning-Gate Controls</h2>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">Student ID</th>
                            <th className="py-2.5 px-3">Name &amp; Guardian</th>
                            <th className="py-2.5 px-3">Class</th>
                            <th className="py-2.5 px-3 text-right">Paid / Tuition</th>
                            <th className="py-2.5 px-3">LMS Access</th>
                            <th className="py-2.5 px-3">Finance Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.students.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2.5 px-3 font-mono">{s.studentIdCode}</td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{s.fullName}</div>
                                <div className="text-[11px] text-slate-500">
                                  Guardian: {s.guardianName} ({s.guardianPhone})
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-semibold">{s.classLevelId}</td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {formatNgn(s.paidNgn)} / {formatNgn(s.tuitionFeeNgn - s.discountNgn)}
                              </td>
                              <td className="py-2.5 px-3 font-medium">
                                {s.learningAccessEnabled ? (
                                  <span className="text-emerald-700">Unlocked</span>
                                ) : (
                                  <span className="text-amber-700">Locked ({humanizeStatus(s.tuitionStatus)})</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={loadingIdCard || !s.registrationFeeVerified}
                                    onClick={() => handleOpenStudentIdCard(s)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F2557] hover:bg-blue-950 disabled:opacity-50 rounded cursor-pointer"
                                  >
                                    <IdCard className="w-3 h-3" />
                                    ID Card PDF
                                  </button>
                                  {!s.learningAccessEnabled && caps?.canFinance && (
                                    <button
                                      type="button"
                                      onClick={() => handleScholarshipUnlock(s.id)}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded cursor-pointer"
                                    >
                                      Approve Scholarship / Instalment
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Release Term Academic Results */}
                  {caps?.canAcademics && data.results.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Academic Results Approval &amp; Release</h2>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Student</th>
                              <th className="py-2.5 px-3">Class / Subject</th>
                              <th className="py-2.5 px-3 text-right">Total</th>
                              <th className="py-2.5 px-3">Grade</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.results.map((r) => (
                              <tr key={r.id}>
                                <td className="py-2.5 px-3 font-semibold text-slate-900">{r.studentName}</td>
                                <td className="py-2.5 px-3">
                                  {r.classLevelId} · {r.subjectTitle}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.totalScore}</td>
                                <td className="py-2.5 px-3 font-mono font-bold text-purple-900">{r.grade}</td>
                                <td className="py-2.5 px-3">{humanizeStatus(r.status)}</td>
                                <td className="py-2.5 px-3">
                                  {r.status !== 'released' && (
                                    <button
                                      type="button"
                                      onClick={() => handleReleaseResult(r.id, 'released')}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded cursor-pointer"
                                    >
                                      Approve &amp; Release
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* 15 Levels Tuition Config */}
                  {caps?.canFinance && (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Configure 15-Level Tuition Schedule (KG1–SSS3)</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        {data.classLevels.map((lvl) => (
                          <div
                            key={lvl.id}
                            className="p-3.5 border border-slate-200 rounded-lg flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-bold text-slate-900">{lvl.code}</div>
                              <div className="text-[11px] text-slate-500">{lvl.section}</div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                defaultValue={lvl.termTuitionNgn}
                                onChange={(e) => setTuitionEdits({ ...tuitionEdits, [lvl.id]: e.target.value })}
                                className="w-24 px-2 py-1 font-mono border border-slate-300 rounded text-right tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveClassTuition(lvl.id)}
                                className="px-2.5 py-1 font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CURRICULUM & LIVE LESSONS MANAGER */}
              {tab === 'curriculum' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Add Digital Library Material</h2>
                    <form onSubmit={handleAddCurriculumResource} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <select
                          value={newResForm.classLevelId}
                          onChange={(e) => {
                            const cid = e.target.value;
                            const firstSub = data.subjects.find((s) => s.classLevelId === cid)?.id || '';
                            setNewResForm({ ...newResForm, classLevelId: cid, subjectId: firstSub });
                          }}
                          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {data.classLevels.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newResForm.subjectId}
                          onChange={(e) => setNewResForm({ ...newResForm, subjectId: e.target.value })}
                          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {data.subjects
                            .filter((s) => s.classLevelId === newResForm.classLevelId)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title}
                              </option>
                            ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        value={newResForm.title}
                        onChange={(e) => setNewResForm({ ...newResForm, title: e.target.value })}
                        placeholder="Resource title"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={5}
                        required
                        value={newResForm.content}
                        onChange={(e) => setNewResForm({ ...newResForm, content: e.target.value })}
                        placeholder="Original reviewed NERDC curriculum content..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Publish to Digital Library
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-slate-950">Published Curriculum Library</h2>
                      <select
                        value={currClassFilter}
                        onChange={(e) => setCurrClassFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {data.classLevels.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="divide-y divide-slate-200 text-xs max-h-[480px] overflow-y-auto">
                      {data.resources
                        .filter((r) => r.classLevelId === currClassFilter)
                        .map((r) => (
                          <div key={r.id} className="py-3 space-y-1">
                            <div className="font-bold text-slate-900">{r.title}</div>
                            <div className="text-slate-500">
                              {r.subjectId} · {r.term} Week {r.weekNumber} · {r.versionLabel} · {r.sourceAttribution}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* DOCUMENTS & CERTIFICATES APPROVAL DESK */}
              {tab === 'documents' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Generate Verified School Document</h2>
                    <form onSubmit={handleGenerateDocument} className="space-y-3 text-xs">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Student</label>
                        <select
                          value={docForm.studentId}
                          onChange={(e) => setDocForm({ ...docForm, studentId: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {data.students.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName} ({s.studentIdCode})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Document Type</label>
                        <select
                          value={docForm.documentType}
                          onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="admission_letter">Admission Letter</option>
                          <option value="student_id_card">Student ID Card</option>
                          <option value="term_report_card">Term Report Card</option>
                          <option value="annual_report_card">Annual Report Card</option>
                          <option value="transcript">Official Transcript</option>
                          <option value="completion_certificate">Completion Certificate</option>
                          <option value="payment_statement">Payment Statement</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        value={docForm.title}
                        onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                        placeholder="Document heading"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={3}
                        required
                        value={docForm.summaryText}
                        onChange={(e) => setDocForm({ ...docForm, summaryText: e.target.value })}
                        placeholder="Verified statement or academic summary..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Generate Document Record
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Document Issuance &amp; Approval Register</h2>
                    <div className="divide-y divide-slate-200 text-xs">
                      {data.documents.map((doc) => (
                        <div key={doc.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-slate-900">{doc.title}</div>
                            <div className="text-slate-500 font-mono">
                              {doc.documentNumber} · {doc.verificationCode} · {doc.studentName} ·{' '}
                              {humanizeStatus(doc.status)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Preview
                            </button>
                            {doc.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleDocumentApproval(doc.id, 'approved')}
                                className="px-2.5 py-1.5 bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {doc.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleDocumentApproval(doc.id, 'revoked')}
                                className="px-2.5 py-1.5 bg-red-50 text-red-800 border border-red-200 rounded-lg font-semibold cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* PUBLIC WEBSITE CMS */}
              {tab === 'cms' && cmsDraft && (
                <form onSubmit={handleSaveCms} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-950">Public Website Content Management System</h2>
                      <p className="text-slate-500 mt-0.5">
                        Edit public banners, school policies, session configuration, bank details, and Riyadh/Kano offices live.
                      </p>
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2.5 font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                    >
                      Save &amp; Publish Website Changes
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Hero Headline</label>
                      <input
                        type="text"
                        value={cmsDraft.heroTitle}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, heroTitle: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Hero Notice Banner</label>
                      <input
                        type="text"
                        value={cmsDraft.heroNotice}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, heroNotice: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-medium text-slate-700 mb-1">Hero Subtitle</label>
                      <textarea
                        rows={2}
                        value={cmsDraft.heroSubtitle}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, heroSubtitle: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Current Academic Session</label>
                      <input
                        type="text"
                        value={cmsDraft.currentSession}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, currentSession: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Registration Fee (NGN)</label>
                      <input
                        type="number"
                        value={cmsDraft.registrationFeeNgn}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, registrationFeeNgn: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Official Bank Name</label>
                      <input
                        type="text"
                        value={cmsDraft.bankName}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, bankName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Official Bank Account Name</label>
                      <input
                        type="text"
                        value={cmsDraft.bankAccountName}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, bankAccountName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Official Bank Account Number</label>
                      <input
                        type="text"
                        value={cmsDraft.bankAccountNumber}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, bankAccountNumber: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-medium text-slate-700 mb-1">Payment Methods &amp; Instructions</label>
                      <textarea
                        rows={3}
                        value={cmsDraft.paymentInstructions}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, paymentInstructions: e.target.value })}
                        placeholder="Add bank transfer, card, mobile money, or international payment instructions shown to families..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Riyadh Office Address</label>
                      <input
                        type="text"
                        value={cmsDraft.offices.riyadh.address}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            offices: { ...cmsDraft.offices, riyadh: { ...cmsDraft.offices.riyadh, address: e.target.value } },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Kano Office Address</label>
                      <input
                        type="text"
                        value={cmsDraft.offices.kano.address}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            offices: { ...cmsDraft.offices, kano: { ...cmsDraft.offices.kano, address: e.target.value } },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </form>
              )}

              {/* SUPER ADMIN GOVERNANCE, INVITATIONS & EMAIL LOG */}
              {tab === 'governance' && caps?.isSA && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Direct Staff Creation & Immediate Staff ID Card Generation */}
                    <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Add Staff Member &amp; Issue Staff ID Card</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Compulsory passport photo required. Auto-generates a unique <span className="font-mono">SNCL-STF-…</span> ID number, position badge, and downloadable CR80 plastic PDF card.
                        </p>
                      </div>
                      <form onSubmit={handleCreateStaff} className="space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={staffForm.fullName}
                            onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                            placeholder="Full Name *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="email"
                            required
                            value={staffForm.email}
                            onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                            placeholder="Email Address *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <select
                            value={staffForm.role}
                            onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as UserRole })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="teacher">Teacher / Facilitator</option>
                            <option value="school_admin">School Administrator</option>
                            <option value="admissions_officer">Admissions Officer</option>
                            <option value="finance_officer">Finance Officer</option>
                            <option value="academic_admin">Academic Administrator</option>
                            <option value="staff">Authorized Staff</option>
                            <option value="super_admin">Additional Super Admin</option>
                          </select>
                          <input
                            type="text"
                            required
                            value={staffForm.staffPosition}
                            onChange={(e) => setStaffForm({ ...staffForm, staffPosition: e.target.value })}
                            placeholder="Staff Position / Title *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={staffForm.department}
                            onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                            placeholder="Department (e.g. Science, HR)"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="tel"
                            value={staffForm.phone}
                            onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                            placeholder="Phone (+966 / +234)"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={staffForm.password}
                            onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                            placeholder="Initial Password (min 8 chars) *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={staffForm.assignedClassIds}
                            onChange={(e) => setStaffForm({ ...staffForm, assignedClassIds: e.target.value })}
                            placeholder="Classes (e.g. JSS1,SSS1)"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div className="p-3 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 flex items-center gap-3">
                          <div className="w-12 h-14 rounded border border-[#0F2557]/30 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                            {staffPhoto ? (
                              <img
                                src={staffPhoto.base64Data}
                                alt="Staff passport preview"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <Camera className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="font-semibold text-slate-900">
                              Compulsory Passport Photo * <span className="text-red-700">(PNG/JPEG, max 2 MB)</span>
                            </div>
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded cursor-pointer">
                              <Upload className="w-3 h-3" />
                              {staffPhoto ? `Change (${staffPhoto.originalName})` : 'Upload Passport Photo'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setError('');
                                  try {
                                    setStaffPhoto(await readPassportPhotoAsBase64(f));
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
                          disabled={creatingStaff}
                          className="w-full py-2.5 font-semibold text-white bg-[#0F2557] hover:bg-blue-950 disabled:opacity-60 rounded-lg cursor-pointer"
                        >
                          {creatingStaff ? 'Creating Staff & Generating ID...' : 'Add Staff & Generate Staff ID Card'}
                        </button>
                      </form>
                    </div>

                    {/* Expiring Invitation Form */}
                    <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Invite Super Admin or Staff Member</h2>
                      <p className="text-xs text-slate-500">
                        Issues a secure 72-hour expiring invitation token. Staff without an attached photo will be required to upload one when activating.
                      </p>
                      <form onSubmit={handleInviteStaff} className="space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={inviteForm.fullName}
                            onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })}
                            placeholder="Full Name *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="email"
                            required
                            value={inviteForm.email}
                            onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                            placeholder="Email Address *"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <select
                            value={inviteForm.role}
                            onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="super_admin">Additional Super Admin</option>
                            <option value="school_admin">School Administrator</option>
                            <option value="admissions_officer">Admissions Officer</option>
                            <option value="finance_officer">Finance Officer</option>
                            <option value="academic_admin">Academic Administrator</option>
                            <option value="teacher">Teacher / Facilitator</option>
                            <option value="staff">Authorized Staff</option>
                          </select>
                          <input
                            type="text"
                            value={inviteForm.staffPosition}
                            onChange={(e) => setInviteForm({ ...inviteForm, staffPosition: e.target.value })}
                            placeholder="Staff Position / Title"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={inviteForm.department}
                            onChange={(e) => setInviteForm({ ...inviteForm, department: e.target.value })}
                            placeholder="Department"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="tel"
                            value={inviteForm.phone}
                            onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
                            placeholder="Phone"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <input
                          type="text"
                          value={inviteForm.assignedClassIds}
                          onChange={(e) => setInviteForm({ ...inviteForm, assignedClassIds: e.target.value })}
                          placeholder="Assigned classes for teachers (e.g. JSS1,JSS2,SSS1)"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded cursor-pointer">
                          <Upload className="w-3 h-3" />
                          {invitePhoto ? `Attached Photo: ${invitePhoto.originalName}` : 'Attach Passport Photo (Optional — required on activation if omitted)'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              setError('');
                              try {
                                setInvitePhoto(await readPassportPhotoAsBase64(f));
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Invalid passport photo.');
                              }
                            }}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="submit"
                          className="w-full py-2.5 font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg cursor-pointer"
                        >
                          Issue Expiring Invitation
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Full-width User Accounts & Staff ID Cards Register */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">User Accounts, Staff IDs &amp; Session Control</h2>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">User</th>
                            <th className="py-2.5 px-3">Staff ID &amp; Position</th>
                            <th className="py-2.5 px-3">Role</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.users.map((u) => {
                            const isStaffUser = u.role !== 'student' && u.role !== 'applicant';
                            return (
                              <tr key={u.id}>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-slate-900">{u.fullName}</div>
                                  <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                                </td>
                                <td className="py-2.5 px-3">
                                  {isStaffUser ? (
                                    <div>
                                      <div className="font-mono font-bold text-blue-900 tabular-nums">
                                        {u.staffIdCode || 'Pending'}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {u.staffPosition || humanizeStatus(u.role)}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-medium">{humanizeStatus(u.role)}</td>
                                <td className="py-2.5 px-3">{humanizeStatus(u.status)}</td>
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap gap-1.5">
                                    {isStaffUser && (
                                      <button
                                        type="button"
                                        disabled={loadingIdCard}
                                        onClick={() => handleOpenUserIdCard(u)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0F2557] hover:bg-blue-950 rounded cursor-pointer"
                                      >
                                        <IdCard className="w-3 h-3" />
                                        ID Card PDF
                                      </button>
                                    )}
                                    {u.role !== 'primary_super_admin' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateUser(u.id, {
                                              status: u.status === 'suspended' ? 'active' : 'suspended',
                                            })
                                          }
                                          className="px-2 py-1 text-[11px] border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                                        >
                                          {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleUpdateUser(u.id, { revokeSessions: true })}
                                          className="px-2 py-1 text-[11px] text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                                        >
                                          Revoke Sessions
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Email Notification Outbox Log */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Email Notification Dispatch Log</h2>
                    <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
                      {data.emailLogs.map((mail) => (
                        <div key={mail.id} className="py-3 space-y-0.5">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-900">{mail.subject}</span>
                            <span className="font-mono text-slate-500">{formatDateShort(mail.createdAt)}</span>
                          </div>
                          <div className="text-slate-500">
                            To: {mail.recipientEmail} · Status: {humanizeStatus(mail.deliveryStatus)}
                          </div>
                          <p className="text-slate-600">{mail.bodyPreview}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* VACANCIES & STAFF RECRUITMENT */}
              {tab === 'vacancies' && (caps?.isSA || caps?.canAcademics) && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-950">Advertise New Staff / Teacher Vacancy</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Applicants register on the Careers Portal using email and password only (Google Sign-In disabled).
                        </p>
                      </div>
                      <form onSubmit={handlePublishVacancy} className="space-y-3 text-xs">
                        <input
                          type="text"
                          required
                          value={vacForm.title}
                          onChange={(e) => setVacForm({ ...vacForm, title: e.target.value })}
                          placeholder="Position Title (e.g., Physics & Math Teacher)"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <select
                            value={vacForm.department}
                            onChange={(e) =>
                              setVacForm({ ...vacForm, department: e.target.value as JobVacancy['department'] })
                            }
                            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Kindergarten">Kindergarten</option>
                            <option value="Primary">Primary</option>
                            <option value="Junior Secondary">Junior Secondary</option>
                            <option value="Senior Secondary">Senior Secondary</option>
                            <option value="Adult Education">Adult Education</option>
                            <option value="Arabic & Islamic Studies">Arabic &amp; Islamic Studies</option>
                            <option value="Administration & Support">Administration &amp; Support</option>
                          </select>
                          <select
                            value={vacForm.employmentType}
                            onChange={(e) =>
                              setVacForm({ ...vacForm, employmentType: e.target.value as JobVacancy['employmentType'] })
                            }
                            className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Full-Time Remote">Full-Time Remote</option>
                            <option value="Part-Time Remote">Part-Time Remote</option>
                            <option value="Contract / Visiting">Contract / Visiting</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={vacForm.location}
                            onChange={(e) => setVacForm({ ...vacForm, location: e.target.value })}
                            placeholder="Location / Time zone"
                            className="px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="date"
                            required
                            value={vacForm.deadline}
                            onChange={(e) => setVacForm({ ...vacForm, deadline: e.target.value })}
                            className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={vacForm.subjects}
                            onChange={(e) => setVacForm({ ...vacForm, subjects: e.target.value })}
                            placeholder="Subjects (comma-separated)"
                            className="px-3 py-2 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={vacForm.compensationRange}
                            onChange={(e) => setVacForm({ ...vacForm, compensationRange: e.target.value })}
                            placeholder="Compensation range"
                            className="px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <input
                          type="text"
                          value={vacForm.languagesRequired}
                          onChange={(e) => setVacForm({ ...vacForm, languagesRequired: e.target.value })}
                          placeholder="Languages required (e.g., English & Arabic)"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <textarea
                          rows={3}
                          required
                          value={vacForm.summary}
                          onChange={(e) => setVacForm({ ...vacForm, summary: e.target.value })}
                          placeholder="Role summary and teaching responsibilities..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <textarea
                          rows={3}
                          value={vacForm.requirements}
                          onChange={(e) => setVacForm({ ...vacForm, requirements: e.target.value })}
                          placeholder="Requirements (one per line)..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <button
                          type="submit"
                          className="w-full py-2.5 font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                        >
                          Publish Vacancy Advertisement
                        </button>
                      </form>
                    </div>

                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-950">Published Vacancies ({vacancies.length})</h2>
                      <div className="divide-y divide-slate-200 text-xs">
                        {vacancies.map((vac) => (
                          <div key={vac.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1 max-w-md">
                              <div className="font-bold text-sm text-slate-900">{vac.title}</div>
                              <div className="text-slate-500">
                                {vac.department} · {vac.employmentType} · Deadline{' '}
                                <span className="font-mono tabular-nums">{formatDateShort(vac.deadline)}</span>
                              </div>
                              <div className="text-slate-600">{vac.location}</div>
                              <div className="font-semibold text-purple-900 capitalize">{vac.status}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleVacancyStatus(vac)}
                              className="px-3 py-1.5 font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {vac.status === 'open' ? 'Close Vacancy' : 'Re-open Vacancy'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Candidate Applications Queue */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">
                      Candidate Applications ({vacancyApps.length})
                    </h2>
                    {vacancyApps.length === 0 ? (
                      <p className="text-xs text-slate-500">No candidate applications submitted yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-200 text-xs">
                        {vacancyApps.map((appRec) => (
                          <div key={appRec.id} className="py-4 space-y-2.5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-0.5">
                                <div className="text-sm font-bold text-slate-900">{appRec.fullName}</div>
                                <div className="text-slate-600">
                                  {appRec.vacancyTitle} · <span className="font-mono">{appRec.applicantEmail}</span> ·{' '}
                                  {appRec.countryCity}
                                </div>
                                <div className="text-slate-500">
                                  {appRec.highestQualification} · {appRec.yearsExperience} yrs experience ·{' '}
                                  {appRec.subjectsOffered || 'General'}
                                </div>
                              </div>
                              <div className="font-semibold text-purple-900">{humanizeStatus(appRec.status)}</div>
                            </div>
                            <p className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-pre-line">
                              {appRec.coverNote}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={vacReviewNotes[appRec.id] || ''}
                                onChange={(e) => setVacReviewNotes({ ...vacReviewNotes, [appRec.id]: e.target.value })}
                                placeholder="Interview date or review note..."
                                className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-300 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateVacancyApp(appRec.id, 'shortlisted')}
                                className="px-3 py-1.5 font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                              >
                                Shortlist
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateVacancyApp(appRec.id, 'interview_invited')}
                                className="px-3 py-1.5 font-semibold text-purple-900 bg-purple-50 hover:bg-purple-100 rounded-lg cursor-pointer"
                              >
                                Invite to Interview
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateVacancyApp(appRec.id, 'accepted')}
                                className="px-3 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateVacancyApp(appRec.id, 'declined')}
                                className="px-3 py-1.5 font-semibold text-red-800 bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {data && (
        <PrintableDocumentModal document={previewDoc} cms={data.cms} onClose={() => setPreviewDoc(null)} />
      )}
      <IdCardModal
        card={idCardModal?.card || null}
        userIdForPhotoUpload={idCardModal?.userIdForPhotoUpload}
        canUploadPhoto={idCardModal?.canUploadPhoto}
        onPhotoUpdated={() => {
          loadOverview();
        }}
        onClose={() => setIdCardModal(null)}
      />
    </div>
  );
};
