import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Download,
  FileCheck2,
  MapPin,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, formatDateShort, formatNgn, humanizeStatus, readFileAsBase64, readPassportPhotoAsBase64 } from '../lib/api';
import type { ClassLevel, CmsContent, EducationSection } from '../shared/types';
import { PrintableDocumentModal } from './PrintableDocumentModal';

const LOGO_URL = '/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png';
const HERO_GLOBAL_IMG = '/src/assets/images/hero_global_students_1798739637824.jpg';
const KG_SAUDI_IMG = '/src/assets/images/kids_saudi_home_learning_1798739639827.jpg';
const PRIMARY_ARAB_IMG = '/src/assets/images/primary_arab_african_study_1798739639746.jpg';
const ADULT_SAUDI_IMG = '/src/assets/images/adult_saudi_online_learner_1798739640685.jpg';
const FACULTY_DIVERSE_IMG = '/src/assets/images/teachers_diverse_faculty_1798739641889.jpg';
const SEC_AFRICA_IMG = '/src/assets/images/program_secondary_1798737369920.jpg';
const HERO_AFRICA_IMG = '/src/assets/images/hero_sncl_academy_1798737370512.jpg';

export type PublicPage =
  | 'home'
  | 'programmes'
  | 'admissions'
  | 'tuition'
  | 'about'
  | 'contact'
  | 'calendar'
  | 'news'
  | 'faq'
  | 'privacy'
  | 'terms';

interface PublicSubjectSummary {
  id: string;
  classLevelId: string;
  code: string;
  title: string;
  category: string;
  nerdcSource: string;
  curriculumVersion: string;
  overview: string;
  learningObjectives: string[];
  schemeOfWork: Array<{ term: string; week: number; topic: string; subtopics: string[] }>;
}

interface PublicWebsiteProps {
  cms: CmsContent;
  classLevels: ClassLevel[];
  subjects: PublicSubjectSummary[];
  stats: { totalLevels: number; totalSubjects: number; totalCurriculumItems: number; officesCount: number };
  onOpenAuth: (tab: 'student' | 'staff' | 'super_admin' | 'activate', token?: string) => void;
  onOpenCareers: () => void;
}

const DRAFT_STORAGE_KEY = 'sncl_admission_draft_v1';

const EMPTY_APP_FORM = {
  applicantFullName: '',
  dateOfBirth: '',
  gender: 'Female',
  nationality: 'Nigerian',
  email: '',
  phone: '',
  residentialAddress: '',
  guardianName: '',
  guardianRelationship: 'Father',
  guardianEmail: '',
  guardianPhone: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  previousSchool: '',
  intendedClassId: 'JSS1',
  educationalHistory: '',
  consentAccepted: false,
};

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  cms,
  classLevels,
  subjects,
  stats,
  onOpenAuth,
  onOpenCareers,
}) => {
  const [page, setPage] = useState<PublicPage>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState<EducationSection>('Kindergarten');
  const [selectedLevelId, setSelectedLevelId] = useState<string>('KG1');
  const [showBlankFormModal, setShowBlankFormModal] = useState(false);

  // Admissions state
  const [admissionSubTab, setAdmissionSubTab] = useState<'apply' | 'pay' | 'track'>('apply');
  const [appForm, setAppForm] = useState(EMPTY_APP_FORM);
  const [appUploads, setAppUploads] = useState<
    Array<{ base64Data: string; originalName: string; mimeType: string; label: string }>
  >([]);
  const [passportPhoto, setPassportPhoto] = useState<{
    base64Data: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [appSubmitting, setAppSubmitting] = useState(false);
  const [appError, setAppError] = useState('');
  const [appSuccess, setAppSuccess] = useState<{ referenceNumber: string; registrationFeeNgn: number } | null>(null);
  const [draftNotice, setDraftNotice] = useState('');

  // Registration fee payment state
  const [payRefNumber, setPayRefNumber] = useState('');
  const [payEmail, setPayEmail] = useState('');
  const [payTransferRef, setPayTransferRef] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Transfer (Manual Verification)');
  const [payUpload, setPayUpload] = useState<{ base64Data: string; originalName: string; mimeType: string } | null>(null);
  const [payStatusMsg, setPayStatusMsg] = useState('');
  const [payError, setPayError] = useState('');
  const [payLoading, setPayLoading] = useState(false);

  // Application tracker state
  const [trackRef, setTrackRef] = useState('');
  const [trackEmail, setTrackEmail] = useState('');
  const [trackResult, setTrackResult] = useState<{
    application: {
      referenceNumber: string;
      applicantFullName: string;
      intendedClassName: string;
      status: string;
      studentIdCode?: string;
      registrationFeeVerified?: boolean;
      idIssued?: boolean;
      activationReady: boolean;
      activationTokenPreview?: string;
      documentsCount: number;
      createdAt: string;
      updatedAt: string;
    };
    registrationFeeNgn: number;
    payments: Array<{
      id: string;
      referenceCode: string;
      amountNgn: number;
      status: string;
      receiptNumber?: string;
      reviewNotes?: string;
      createdAt: string;
    }>;
  } | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  // Contact form state
  const [contactForm, setContactForm] = useState({
    fullName: '',
    email: '',
    office: 'riyadh',
    subject: '',
    message: '',
  });
  const [contactNotice, setContactNotice] = useState('');
  const [contactError, setContactError] = useState('');

  // Document verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    document?: {
      documentNumber: string;
      title: string;
      studentName: string;
      studentIdCode: string;
      classLevelId: string;
      academicSession: string;
      approvedBy?: string;
      issuedAt?: string;
    };
  } | null>(null);
  const [verifyError, setVerifyError] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        setAppForm({ ...EMPTY_APP_FORM, ...JSON.parse(saved) });
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const navigateTo = (target: PublicPage) => {
    setPage(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(appForm));
      setDraftNotice('Draft saved locally on this device. You may return and complete your submission anytime.');
    } catch {
      setDraftNotice('Could not save draft in browser storage.');
    }
  };

  const handleAppUpload = async (e: React.ChangeEvent<HTMLInputElement>, label: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAppError('');
    try {
      const encoded = await readFileAsBase64(file);
      setAppUploads((prev) => [...prev.filter((item) => item.label !== label), { ...encoded, label }]);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Invalid file.');
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppError('');
    if (!passportPhoto) {
      setAppError('A clear passport photograph (PNG or JPEG, max 2 MB) is compulsory to submit your application.');
      return;
    }
    setAppSubmitting(true);
    try {
      const res = await apiRequest<{
        application: { referenceNumber: string; registrationFeeNgn: number };
      }>('/api/admissions/apply', {
        method: 'POST',
        body: { ...appForm, passportPhoto, uploads: appUploads },
        auth: false,
      });
      setAppSuccess(res.application);
      setPayRefNumber(res.application.referenceNumber);
      setPayEmail(appForm.guardianEmail);
      setTrackRef(res.application.referenceNumber);
      setTrackEmail(appForm.guardianEmail);
      setPassportPhoto(null);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Could not submit application.');
    } finally {
      setAppSubmitting(false);
    }
  };

  const handleSubmitRegPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    setPayStatusMsg('');
    setPayLoading(true);
    try {
      await apiRequest('/api/admissions/registration-payment', {
        method: 'POST',
        body: {
          referenceNumber: payRefNumber,
          email: payEmail,
          paymentReference: payTransferRef,
          paymentMethod: payMethod,
          evidenceUpload: payUpload,
        },
        auth: false,
      });
      setPayStatusMsg(
        'Registration fee evidence submitted. Status is now "Payment Under Review" pending manual verification by our Finance Officer.'
      );
      setPayTransferRef('');
      setPayUpload(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Could not submit payment evidence.');
    } finally {
      setPayLoading(false);
    }
  };

  const handleTrackApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    setTrackLoading(true);
    try {
      const res = await apiRequest<typeof trackResult>(
        `/api/admissions/status?ref=${encodeURIComponent(trackRef)}&email=${encodeURIComponent(trackEmail)}`,
        { auth: false }
      );
      setTrackResult(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Application lookup failed.');
    } finally {
      setTrackLoading(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    setContactNotice('');
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: contactForm,
        auth: false,
      });
      setContactNotice(res.message);
      setContactForm({ fullName: '', email: '', office: 'riyadh', subject: '', message: '' });
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Could not submit message.');
    }
  };

  const handleVerifyDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifyResult(null);
    try {
      const res = await apiRequest<typeof verifyResult>(
        `/api/documents/verify/${encodeURIComponent(verifyCode.trim())}`,
        { auth: false }
      );
      setVerifyResult(res);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Document verification failed.');
    }
  };

  const levelsInSelectedSection = classLevels.filter((l) => l.section === selectedSection);
  const activeLevel = classLevels.find((l) => l.id === selectedLevelId) || levelsInSelectedSection[0];
  const subjectsForActiveLevel = subjects.filter((s) => s.classLevelId === activeLevel?.id);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar Contract: Exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: School Logo & Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={LOGO_URL}
              alt="SNCL ACADEMY Logo"
              className="w-10 h-10 object-contain shrink-0"
            />
            <span>{cms.schoolName}</span>
          </button>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Primary">
            {(
              [
                { id: 'programmes', label: 'Programmes' },
                { id: 'admissions', label: 'Admissions' },
                { id: 'tuition', label: 'Tuition' },
                { id: 'contact', label: 'Contact' },
              ] as const
            ).map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => navigateTo(link.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                  page === link.id
                    ? 'text-blue-900 font-semibold border-b-2 border-blue-800'
                    : 'hover:text-blue-900'
                }`}
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onOpenCareers}
              className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-blue-900 cursor-pointer"
            >
              Careers
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('student')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Portal Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-slate-200 px-6 py-4 space-y-2">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'programmes', label: 'Programmes (KG1–SSS3)' },
                { id: 'admissions', label: 'Admissions & Application' },
                { id: 'tuition', label: 'Tuition & Fees' },
                { id: 'calendar', label: 'Academic Calendar' },
                { id: 'news', label: 'News & Events' },
                { id: 'faq', label: 'FAQs' },
                { id: 'about', label: 'About SNCL ACADEMY' },
                { id: 'contact', label: 'Contact (Riyadh & Kano)' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className="block w-full text-left py-2 text-sm font-medium text-slate-700 hover:text-blue-900 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCareers();
              }}
              className="block w-full text-left py-2 text-sm font-semibold text-blue-800 hover:text-blue-950 cursor-pointer"
            >
              Teacher &amp; Staff Vacancies (Careers)
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ======================== HOME PAGE ======================== */}
        {page === 'home' && (
          <>
            {/* Hero Section — Balanced 2-column split with items-stretch */}
            <section className="max-w-7xl mx-auto px-6 pt-12 pb-14 lg:pt-16 lg:pb-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-xs font-medium text-purple-800">
                    {cms.heroNotice} · Riyadh &amp; Kano Administrative Offices
                  </p>
                  <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold tracking-tight leading-[1.08] text-slate-950 text-balance">
                    {cms.heroTitle}
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                    {cms.heroSubtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAdmissionSubTab('apply');
                        navigateTo('admissions');
                      }}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Start Admission Application
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('programmes')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-blue-900 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Explore 15 Class Levels
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative w-full h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={HERO_GLOBAL_IMG}
                      alt="Saudi and Arab students learning comfortably from home in live SNCL ACADEMY virtual classes"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* 4-column institutional proof strip in a full-width row below the hero split */}
              <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
                <div>
                  <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums">
                    {stats.totalLevels} Levels
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Full progression from KG1 through SSS3
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums">
                    {stats.totalSubjects} Subjects
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Structured international &amp; NERDC-aligned syllabi
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-bold text-purple-900 tabular-nums">
                    {formatNgn(cms.registrationFeeNgn)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Application fee with Finance-verified receipts
                  </div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums">
                    Africa · Gulf
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Saudi Arabia, Arab nations &amp; African countries
                  </div>
                </div>
              </div>
            </section>

            {/* Educational Pathways Section */}
            <section className="bg-slate-50 border-y border-slate-200 py-16 lg:py-20">
              <div className="max-w-7xl mx-auto px-6 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-purple-800">Africa · Saudi Arabia · Arab Nations</p>
                    <h2 className="text-3xl font-bold tracking-tight text-slate-950 text-balance">
                      Four structured school divisions for kids, teens, and home-based learners
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('programmes')}
                    className="text-sm font-semibold text-blue-800 hover:text-blue-950 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Complete Curriculum Catalogue
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    {
                      section: 'Kindergarten' as EducationSection,
                      firstLevel: 'KG1',
                      range: 'KG1 – KG3 · Ages 3–6',
                      img: KG_SAUDI_IMG,
                      alt: 'Young Saudi children learning from home with a tablet and blocks',
                      desc: 'Early phonics, concrete numeracy, rhymes, hygiene, and warm home-based circle time for young learners across Saudi Arabia and Africa.',
                    },
                    {
                      section: 'Primary' as EducationSection,
                      firstLevel: 'PRI1',
                      range: 'Primary 1 – 6 · Ages 6–12',
                      img: PRIMARY_ARAB_IMG,
                      alt: 'Young Arab student studying geometry on a laptop at home',
                      desc: 'Strong foundational mastery in English, Mathematics, Science & Technology, History, and values education delivered live to your home.',
                    },
                    {
                      section: 'Junior Secondary' as EducationSection,
                      firstLevel: 'JSS1',
                      range: 'JSS1 – JSS3 · Ages 12–15',
                      img: SEC_AFRICA_IMG,
                      alt: 'African junior secondary students attending interactive online classes',
                      desc: 'Upper Basic secondary mastery including Business Studies, STEM foundations, Arabic support, and structured exam preparation.',
                    },
                    {
                      section: 'Senior Secondary' as EducationSection,
                      firstLevel: 'SSS1',
                      range: 'SSS1 – SSS3 · Ages 15–18 & Adult Track',
                      img: HERO_AFRICA_IMG,
                      alt: 'Diverse African and international secondary students preparing for senior exams',
                      desc: 'Comprehensive science, humanities, and commercial streams preparing teens and adult learners for WAEC, NECO, and regional equivalency exams.',
                    },
                  ].map((card) => (
                    <article
                      key={card.section}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={card.img}
                          alt={card.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-2">
                          <div className="text-xs text-slate-500 font-mono tabular-nums">{card.range}</div>
                          <h3 className="text-lg font-bold text-slate-900">{card.section}</h3>
                          <p className="text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSection(card.section);
                            setSelectedLevelId(card.firstLevel);
                            navigateTo('programmes');
                          }}
                          className="text-xs font-semibold text-blue-800 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer"
                        >
                          Inspect Subjects &amp; Scheme
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* Adult Home-Based Learning & Diverse Faculty Showcase */}
            <section className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
                <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <img
                      src={ADULT_SAUDI_IMG}
                      alt="Saudi adult learners studying online comfortably from their home office"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-purple-800">Flexible Home-Based Pathways</p>
                      <h3 className="text-2xl font-bold tracking-tight text-slate-950">
                        Built for adults, families &amp; learners overcoming barriers to physical classes
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Whether you live in Riyadh, Jeddah, Cairo, Kano, Lagos, or beyond, SNCL ACADEMY lets children, teens, and adult learners complete live teacher-led classes from the safety and comfort of home—without daily commutes, residency barriers, or rigid campus schedules.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAdmissionSubTab('apply');
                        navigateTo('admissions');
                      }}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-800 hover:text-blue-950 cursor-pointer w-fit"
                    >
                      Apply for Home-Based Study
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>

                <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <img
                      src={FACULTY_DIVERSE_IMG}
                      alt="Saudi male teacher and African female teacher co-teaching live online classes"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-purple-800">Diverse Faculty · Open Recruitment</p>
                      <h3 className="text-2xl font-bold tracking-tight text-slate-950">
                        Saudi, Arab &amp; African educators teaching together — join our faculty
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Our live classrooms are led by qualified teachers across Africa, Saudi Arabia, and the Arab world. Explore advertised teaching and staff vacancies and apply securely using an email address and password account.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenCareers}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg transition-colors cursor-pointer w-fit"
                    >
                      Browse Teacher &amp; Staff Vacancies
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              </div>
            </section>

            {/* Transparent 4-Step Enrolment & Fee Verification Architecture */}
            <section className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-medium text-purple-800">Verified Admissions &amp; Financial Governance</p>
                  <h2 className="text-3xl font-bold tracking-tight text-slate-950 text-balance">
                    A clear, auditable path from application to live classroom access
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Every admission, registration payment, and termly tuition record is verified by authorized SNCL ACADEMY officers before student accounts transition to enrolled learning status.
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAdmissionSubTab('track');
                        navigateTo('admissions');
                      }}
                      className="px-4 py-2 text-xs font-semibold text-blue-900 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Track Existing Application
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBlankFormModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-blue-900 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      Download Printable Application Form
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 divide-y divide-slate-200 border-y border-slate-200">
                  {[
                    {
                      num: '01.',
                      title: 'Submit Online or Uploaded PDF Application',
                      detail:
                        'Select your intended level (KG1–SSS3), upload supporting documents, accept guardian child-protection consent, and receive a unique Application Reference Number.',
                    },
                    {
                      num: '02.',
                      title: `Registration Fee Verification (${formatNgn(cms.registrationFeeNgn)})`,
                      detail:
                        'Submit payment evidence for the ₦10,000 registration fee. Our Finance Officer manually verifies bank settlement before advancing the file to Admissions.',
                    },
                    {
                      num: '03.',
                      title: 'Admissions Decision & Secure Account Activation',
                      detail:
                        'Approved learners receive a unique Student ID, an official Admission Letter, and an expiring activation link to set their own credentials.',
                    },
                    {
                      num: '04.',
                      title: 'Tuition Verification & Classroom Unlock',
                      detail:
                        'Once term tuition is confirmed by Finance, the server activates full access to the student’s enrolled class library, live Google Meet sessions, and assessments.',
                    },
                  ].map((step) => (
                    <div key={step.num} className="py-5 grid grid-cols-12 gap-4">
                      <div className="col-span-2 sm:col-span-1 font-mono text-sm font-semibold text-purple-800 tabular-nums">
                        {step.num}
                      </div>
                      <div className="col-span-10 sm:col-span-11 space-y-1">
                        <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{step.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* News, Events & Official Document Verification */}
            <section className="bg-slate-50 border-t border-slate-200 py-16">
              <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-7 space-y-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-2xl font-bold text-slate-950">School Announcements &amp; News</h2>
                    <button
                      type="button"
                      onClick={() => navigateTo('news')}
                      className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
                    >
                      View All News &amp; Events
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl px-6">
                    {cms.newsItems.slice(0, 3).map((item) => (
                      <article key={item.id} className="py-5 space-y-1.5">
                        <div className="text-xs text-slate-500">
                          <span>{item.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">{formatDateShort(item.date)}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>
                      </article>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-6">
                  <h2 className="text-2xl font-bold text-slate-950">Verify Official School Document</h2>
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Confirm the authenticity of any SNCL ACADEMY Admission Letter, Fee Receipt, Report Card, Transcript, or Certificate using its printed Verification Code.
                    </p>
                    <form onSubmit={handleVerifyDocument} className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="e.g., VRF-SNCL-98A4C2"
                        className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Verify
                      </button>
                    </form>
                    {verifyError && <p className="text-xs text-red-700">{verifyError}</p>}
                    {verifyResult?.valid && verifyResult.document && (
                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-950 space-y-1">
                        <div className="font-semibold flex items-center gap-1.5 text-emerald-800">
                          <FileCheck2 className="w-4 h-4" />
                          Verified Authentic SNCL ACADEMY Record
                        </div>
                        <div>Document: {verifyResult.document.title}</div>
                        <div className="font-mono tabular-nums">
                          Ref: {verifyResult.document.documentNumber} · Student ID: {verifyResult.document.studentIdCode}
                        </div>
                        <div>
                          Learner: {verifyResult.document.studentName} ({verifyResult.document.classLevelId}) · Session{' '}
                          {verifyResult.document.academicSession}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Direct Role Portals Box */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Dedicated School Portals</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAuth('student')}
                        className="px-3 py-2.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                      >
                        Student Portal
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('staff')}
                        className="px-3 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        Teacher &amp; Staff
                      </button>
                      <button
                        type="button"
                        onClick={onOpenCareers}
                        className="px-3 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
                      >
                        Teacher Vacancies
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('super_admin')}
                        className="px-3 py-2.5 text-xs font-semibold text-purple-900 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors cursor-pointer"
                      >
                        Super Admin
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ======================== PROGRAMMES PAGE (15 LEVELS) ======================== */}
        {page === 'programmes' && (
          <section className="max-w-7xl mx-auto px-6 py-12 space-y-8">
            <div className="space-y-2 max-w-3xl">
              <p className="text-xs font-medium text-purple-800">NERDC Nigerian National Curriculum</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
                Educational Programmes (KG1 to SSS3)
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Select any school division and class level below to inspect its official subject list, NERDC curriculum source, learning objectives, and term-by-term scheme of work.
              </p>
            </div>

            {/* Division Segmented Filter */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(['Kindergarten', 'Primary', 'Junior Secondary', 'Senior Secondary'] as EducationSection[]).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setSelectedSection(sec);
                    const first = classLevels.find((l) => l.section === sec);
                    if (first) setSelectedLevelId(first.id);
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSection === sec ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Levels within Division */}
              <div className="lg:col-span-4 space-y-2">
                {levelsInSelectedSection.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setSelectedLevelId(lvl.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      activeLevel?.id === lvl.id
                        ? 'bg-blue-50/60 border-blue-800'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">{lvl.name}</span>
                      <span className="font-mono text-xs font-semibold text-blue-900 tabular-nums">
                        {formatNgn(lvl.termTuitionNgn)}/term
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Age {lvl.ageRange} · {subjects.filter((s) => s.classLevelId === lvl.id).length} Core &amp; Pathway Subjects
                    </p>
                  </button>
                ))}
              </div>

              {/* Right: Active Level Details & Subject Catalogue */}
              {activeLevel && (
                <div className="lg:col-span-8 space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          {activeLevel.section} · Recommended Age {activeLevel.ageRange}
                        </p>
                        <h2 className="text-2xl font-bold text-slate-950 mt-0.5">{activeLevel.name}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAppForm((prev) => ({ ...prev, intendedClassId: activeLevel.id }));
                          setAdmissionSubTab('apply');
                          navigateTo('admissions');
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Apply for {activeLevel.code}
                      </button>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">{activeLevel.description}</p>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-base font-bold text-slate-900">
                      Prescribed NERDC Subjects for {activeLevel.name}
                    </h3>
                    <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl">
                      {subjectsForActiveLevel.map((sub) => (
                        <div key={sub.id} className="p-5 space-y-3">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-blue-800 shrink-0" />
                              {sub.title}
                            </h4>
                            <span className="text-xs text-slate-500 font-mono">
                              {sub.code} · {sub.category}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 leading-relaxed">{sub.overview}</p>
                          <div className="text-xs text-slate-500">
                            Source: {sub.nerdcSource} · {sub.curriculumVersion}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                            <div>
                              <div className="text-xs font-semibold text-slate-800 mb-1">Key Learning Objectives</div>
                              <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                                {sub.learningObjectives.map((obj) => (
                                  <li key={obj}>{obj}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-slate-800 mb-1">Termly Scheme Overview</div>
                              <ul className="text-xs text-slate-600 space-y-1">
                                {sub.schemeOfWork.slice(0, 3).map((w) => (
                                  <li key={`${w.term}-${w.week}`}>
                                    <span className="font-medium text-slate-800">{w.term}:</span> {w.topic}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ======================== ADMISSIONS PAGE ======================== */}
        {page === 'admissions' && (
          <section className="max-w-6xl mx-auto px-6 py-12 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-medium text-purple-800">
                  {cms.currentSession} Academic Session · Registration Fee {formatNgn(cms.registrationFeeNgn)}
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
                  Online Admissions Portal
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Complete your child’s admission application online, upload supporting documents or a completed PDF form, submit your ₦10,000 registration fee evidence, and track application status securely.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBlankFormModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-900 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Blank PDF Form
              </button>
            </div>

            {/* Admissions Sub-Navigation */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(
                [
                  { id: 'apply', label: '1. Online Application Form' },
                  { id: 'pay', label: `2. Submit ₦${cms.registrationFeeNgn.toLocaleString()} Fee Evidence` },
                  { id: 'track', label: '3. Check Application Status' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdmissionSubTab(t.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    admissionSubTab === t.id ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {admissionSubTab === 'apply' && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                {appSuccess ? (
                  <div className="space-y-5 py-4">
                    <div className="flex items-center gap-2 text-emerald-700 font-bold text-lg">
                      <CheckCircle2 className="w-6 h-6" />
                      Application Submitted Successfully
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                      Your application has been recorded and assigned the reference number below. Next, pay the initial{' '}
                      <strong>{formatNgn(appSuccess.registrationFeeNgn)}</strong> registration fee and submit your transfer reference for Finance Office verification.
                    </p>
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg inline-block">
                      <div className="text-xs text-slate-500">Application Reference Number</div>
                      <div className="font-mono text-2xl font-bold text-blue-950 tabular-nums mt-1">
                        {appSuccess.referenceNumber}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setAdmissionSubTab('pay')}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Proceed to Submit ₦10,000 Registration Fee Evidence
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppSuccess(null);
                          setAppForm(EMPTY_APP_FORM);
                          setAppUploads([]);
                          setPassportPhoto(null);
                        }}
                        className="px-4 py-2.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Submit Another Application
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitApplication} className="space-y-8">
                    {appError && (
                      <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                        {appError}
                      </div>
                    )}
                    {draftNotice && (
                      <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                        {draftNotice}
                      </div>
                    )}

                    {/* Section A: Applicant Details */}
                    <div className="space-y-4">
                      <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-200">
                        01. Applicant &amp; Placement Information
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Applicant Full Name *</label>
                          <input
                            type="text"
                            required
                            value={appForm.applicantFullName}
                            onChange={(e) => setAppForm({ ...appForm, applicantFullName: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
                          <input
                            type="date"
                            required
                            value={appForm.dateOfBirth}
                            onChange={(e) => setAppForm({ ...appForm, dateOfBirth: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
                          <select
                            value={appForm.gender}
                            onChange={(e) => setAppForm({ ...appForm, gender: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Nationality *</label>
                          <input
                            type="text"
                            required
                            value={appForm.nationality}
                            onChange={(e) => setAppForm({ ...appForm, nationality: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Intended Class Level (KG1–SSS3) *</label>
                          <select
                            value={appForm.intendedClassId}
                            onChange={(e) => setAppForm({ ...appForm, intendedClassId: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            {classLevels.map((lvl) => (
                              <option key={lvl.id} value={lvl.id}>
                                {lvl.name} — {formatNgn(lvl.termTuitionNgn)}/term
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Student / Account Email *</label>
                          <input
                            type="email"
                            required
                            value={appForm.email}
                            onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                            placeholder="Used for student portal login"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Primary Contact Phone *</label>
                          <input
                            type="tel"
                            required
                            value={appForm.phone}
                            onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })}
                            placeholder="+234 or +966 ..."
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 mb-1">Residential Address *</label>
                          <input
                            type="text"
                            required
                            value={appForm.residentialAddress}
                            onChange={(e) => setAppForm({ ...appForm, residentialAddress: e.target.value })}
                            placeholder="City, State/Province, Country"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      {/* Compulsory Passport Photograph */}
                      <div className="mt-4 p-4 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <div className="w-20 h-24 rounded-lg border-2 border-[#0F2557]/30 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                          {passportPhoto ? (
                            <img
                              src={passportPhoto.base64Data}
                              alt="Uploaded student passport photograph preview"
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <Camera className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div className="flex-1 space-y-1.5">
                          <div className="text-xs font-bold text-slate-900">
                            Compulsory Passport Photograph * <span className="text-red-700">(Required)</span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Upload a recent clear head-and-shoulders photo (PNG or JPEG, max 2 MB). Once your ₦10,000 registration fee is paid and acknowledged by Admin, this photo will be printed on your auto-generated plastic Student ID Card PDF.
                          </p>
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {passportPhoto ? `Change Photo (${passportPhoto.originalName})` : 'Upload Passport Photo'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setAppError('');
                                try {
                                  setPassportPhoto(await readPassportPhotoAsBase64(file));
                                } catch (err) {
                                  setAppError(err instanceof Error ? err.message : 'Invalid passport photo.');
                                }
                              }}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Section B: Parent/Guardian & Emergency Contact */}
                    <div className="space-y-4">
                      <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-200">
                        02. Parent / Guardian &amp; Emergency Contact
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Parent / Guardian Full Name *</label>
                          <input
                            type="text"
                            required
                            value={appForm.guardianName}
                            onChange={(e) => setAppForm({ ...appForm, guardianName: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Relationship *</label>
                          <select
                            value={appForm.guardianRelationship}
                            onChange={(e) => setAppForm({ ...appForm, guardianRelationship: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Father">Father</option>
                            <option value="Mother">Mother</option>
                            <option value="Legal Guardian">Legal Guardian</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Guardian Email *</label>
                          <input
                            type="email"
                            required
                            value={appForm.guardianEmail}
                            onChange={(e) => setAppForm({ ...appForm, guardianEmail: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Guardian Phone *</label>
                          <input
                            type="tel"
                            required
                            value={appForm.guardianPhone}
                            onChange={(e) => setAppForm({ ...appForm, guardianPhone: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Name *</label>
                          <input
                            type="text"
                            required
                            value={appForm.emergencyContactName}
                            onChange={(e) => setAppForm({ ...appForm, emergencyContactName: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Phone *</label>
                          <input
                            type="tel"
                            required
                            value={appForm.emergencyContactPhone}
                            onChange={(e) => setAppForm({ ...appForm, emergencyContactPhone: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section C: Educational History & Supporting Documents */}
                    <div className="space-y-4">
                      <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-200">
                        03. Previous Schooling &amp; Supporting Documents
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Previous School (if applicable)</label>
                          <input
                            type="text"
                            value={appForm.previousSchool}
                            onChange={(e) => setAppForm({ ...appForm, previousSchool: e.target.value })}
                            placeholder="Leave blank for first-time Kindergarten entrants"
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Relevant Educational History / Notes</label>
                          <input
                            type="text"
                            value={appForm.educationalHistory}
                            onChange={(e) => setAppForm({ ...appForm, educationalHistory: e.target.value })}
                            placeholder="Last class completed, learning accommodations, etc."
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                        {[
                          { key: 'Birth Certificate / ID', desc: 'PDF, PNG or JPEG (max 2 MB)' },
                          { key: 'Previous Report Card', desc: 'Optional for KG1 entrants' },
                          { key: 'Completed PDF Application Form', desc: 'Optional if uploading signed PDF' },
                        ].map((docSlot) => {
                          const uploaded = appUploads.find((u) => u.label === docSlot.key);
                          return (
                            <label
                              key={docSlot.key}
                              className="block p-4 border border-dashed border-slate-300 rounded-lg hover:border-blue-700 cursor-pointer bg-slate-50/50"
                            >
                              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                                <Upload className="w-4 h-4 text-blue-800 shrink-0" />
                                {docSlot.key}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">
                                {uploaded ? `Attached: ${uploaded.originalName}` : docSlot.desc}
                              </p>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                onChange={(e) => handleAppUpload(e, docSlot.key)}
                                className="sr-only"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section D: Child Privacy & Guardian Declaration */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                      <label className="flex items-start gap-3 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={appForm.consentAccepted}
                          onChange={(e) => setAppForm({ ...appForm, consentAccepted: e.target.checked })}
                          className="mt-0.5 rounded border-slate-400"
                        />
                        <span className="leading-relaxed">
                          I declare that the information provided is accurate and consent to SNCL ACADEMY collecting and storing this data strictly for educational admissions, child protection, and Nigerian National Curriculum administration. I acknowledge that the ₦10,000 registration fee is separate from termly tuition and that learning library access activates only after Finance verifies tuition payment.
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        className="px-4 py-2.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                      >
                        Save Progress Locally
                      </button>
                      <button
                        type="submit"
                        disabled={appSubmitting}
                        className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
                      >
                        {appSubmitting ? 'Submitting Application...' : 'Submit Admission Application'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {admissionSubTab === 'pay' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Submit Registration Fee Payment Evidence ({formatNgn(cms.registrationFeeNgn)})
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Uploading a receipt or transfer reference submits your payment for manual review. Payment is never treated as confirmed until an authorized Finance Officer verifies settlement.
                    </p>
                  </div>

                  {payError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">{payError}</div>
                  )}
                  {payStatusMsg && (
                    <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                      {payStatusMsg}
                    </div>
                  )}

                  <form onSubmit={handleSubmitRegPayment} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Application Reference Number *</label>
                        <input
                          type="text"
                          required
                          value={payRefNumber}
                          onChange={(e) => setPayRefNumber(e.target.value)}
                          placeholder="SNCL-APP-2026-1042"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Applicant or Guardian Email *</label>
                        <input
                          type="email"
                          required
                          value={payEmail}
                          onChange={(e) => setPayEmail(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Bank Transfer / Teller Reference *</label>
                        <input
                          type="text"
                          required
                          value={payTransferRef}
                          onChange={(e) => setPayTransferRef(e.target.value)}
                          placeholder="e.g., NIP-20261231-99402"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Bank Transfer (Manual Verification)">Bank Transfer (Manual Verification)</option>
                          <option value="International Wire / SAR Remittance">International Wire / SAR Remittance</option>
                          <option value="Bank Deposit Slip">Bank Deposit Slip</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Upload Transfer Receipt (PDF, PNG, JPEG — max 2 MB)
                      </label>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            const encoded = await readFileAsBase64(f);
                            setPayUpload(encoded);
                          } catch (err) {
                            setPayError(err instanceof Error ? err.message : 'Invalid file');
                          }
                        }}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={payLoading}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {payLoading ? 'Submitting Evidence...' : `Submit ${formatNgn(cms.registrationFeeNgn)} Payment for Review`}
                    </button>
                  </form>
                </div>

                <aside className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">Official School Payment Account</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{cms.paymentInstructions}</p>
                  <dl className="text-xs space-y-2.5 pt-2 border-t border-slate-200">
                    <div>
                      <dt className="text-slate-500">Account Name</dt>
                      <dd className="font-semibold text-slate-900">{cms.bankAccountName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Bank</dt>
                      <dd className="font-semibold text-slate-900">{cms.bankName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Account Number</dt>
                      <dd className="font-mono font-semibold text-slate-900 tabular-nums">{cms.bankAccountNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Registration Fee</dt>
                      <dd className="font-mono font-bold text-purple-900 tabular-nums">{formatNgn(cms.registrationFeeNgn)}</dd>
                    </div>
                  </dl>
                </aside>
              </div>
            )}

            {admissionSubTab === 'track' && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
                <form onSubmit={handleTrackApplication} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Application Reference Number</label>
                    <input
                      type="text"
                      required
                      value={trackRef}
                      onChange={(e) => setTrackRef(e.target.value)}
                      placeholder="e.g., SNCL-APP-2026-1042"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Applicant or Guardian Email</label>
                    <input
                      type="email"
                      required
                      value={trackEmail}
                      onChange={(e) => setTrackEmail(e.target.value)}
                      placeholder="e.g., usman.shehu@example.com"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={trackLoading}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      Check
                    </button>
                  </div>
                </form>

                {trackError && <p className="text-xs text-red-700">{trackError}</p>}

                {trackResult && (
                  <div className="pt-6 border-t border-slate-200 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {trackResult.application.referenceNumber} · Submitted {formatDateShort(trackResult.application.createdAt)}
                        </p>
                        <h3 className="text-xl font-bold text-slate-950 mt-1">
                          {trackResult.application.applicantFullName}
                        </h3>
                        <p className="text-sm text-slate-600">Intended Class: {trackResult.application.intendedClassName}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Current Application Status</div>
                        <div className="text-sm font-bold text-purple-900 mt-0.5">
                          {humanizeStatus(trackResult.application.status)}
                        </div>
                      </div>
                    </div>

                    {trackResult.application.studentIdCode && trackResult.application.idIssued ? (
                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2 text-xs text-emerald-950">
                        <div className="font-bold text-emerald-900">
                          Fully Registered &amp; Approved — Student ID:{' '}
                          <span className="font-mono">{trackResult.application.studentIdCode}</span>
                        </div>
                        <p>
                          Your ₦10,000 registration fee has been verified and a successful registration email containing your Student ID has been dispatched to your registered email address. Activate your portal below to download your printable CR80 plastic Student ID Card PDF and Admission Letter.
                        </p>
                        {trackResult.application.activationTokenPreview && (
                          <button
                            type="button"
                            onClick={() => onOpenAuth('activate', trackResult.application.activationTokenPreview)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                          >
                            Activate Account &amp; Access ID Card PDF
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 leading-relaxed">
                        <strong>Student ID Issuance Pending:</strong> Your Student ID number and printable plastic ID Card PDF can only be issued after the{' '}
                        <span className="font-mono font-semibold">{formatNgn(trackResult.registrationFeeNgn)}</span>{' '}
                        registration fee has been paid and acknowledged by Admin/Finance, and your application is formally approved.
                      </div>
                    )}

                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-slate-800">Registration Fee Records</h4>
                      {trackResult.payments.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No registration fee payment submitted yet. Fee required: {formatNgn(trackResult.registrationFeeNgn)}.
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                              <tr>
                                <th className="py-2.5 px-3 font-semibold">Transfer Ref</th>
                                <th className="py-2.5 px-3 font-semibold">Amount</th>
                                <th className="py-2.5 px-3 font-semibold">Status</th>
                                <th className="py-2.5 px-3 font-semibold">Receipt</th>
                                <th className="py-2.5 px-3 font-semibold">Notes</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {trackResult.payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-2.5 px-3 font-mono">{p.referenceCode}</td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums">{formatNgn(p.amountNgn)}</td>
                                  <td className="py-2.5 px-3 font-medium">{humanizeStatus(p.status)}</td>
                                  <td className="py-2.5 px-3 font-mono">{p.receiptNumber || '—'}</td>
                                  <td className="py-2.5 px-3 text-slate-600">{p.reviewNotes || 'Awaiting Finance review'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ======================== TUITION & FEES PAGE ======================== */}
        {page === 'tuition' && (
          <section className="max-w-6xl mx-auto px-6 py-12 space-y-8">
            <div className="space-y-2 max-w-3xl">
              <p className="text-xs font-medium text-purple-800">{cms.currentSession} Schedule of Fees (Nigerian Naira)</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
                Tuition &amp; Fee Information
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Application registration fees ({formatNgn(cms.registrationFeeNgn)}) and termly school tuition are managed as separate auditable transactions. Learning library and live Google Meet access activates after Finance verifies tuition settlement.
              </p>
            </div>

            <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Class Level</th>
                    <th className="py-3 px-4 font-semibold">School Division</th>
                    <th className="py-3 px-4 font-semibold">Age Range</th>
                    <th className="py-3 px-4 font-semibold text-right">Term Tuition (NGN)</th>
                    <th className="py-3 px-4 font-semibold text-right">3-Term Session Est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classLevels.map((lvl) => (
                    <tr key={lvl.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{lvl.name}</td>
                      <td className="py-3 px-4 text-slate-600">{lvl.section}</td>
                      <td className="py-3 px-4 text-slate-600">{lvl.ageRange}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-blue-950 tabular-nums">
                        {formatNgn(lvl.termTuitionNgn)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {formatNgn(lvl.termTuitionNgn * 3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2">
                <h2 className="text-base font-bold text-slate-900">Registration Fee vs. Tuition Policy</h2>
                <p className="text-slate-600 leading-relaxed">
                  Every new applicant pays a one-time {formatNgn(cms.registrationFeeNgn)} registration fee before admissions review. Tuition is invoiced only after an official Offer of Admission is issued. Scholarships, sibling discounts, and approved instalments are recorded directly in the Finance ledger by authorized officers.
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2">
                <h2 className="text-base font-bold text-slate-900">Authorized School Account</h2>
                <p className="text-slate-600">
                  {cms.bankAccountName} · {cms.bankName}
                </p>
                <p className="font-mono font-semibold text-blue-950 tabular-nums">{cms.bankAccountNumber}</p>
              </div>
            </div>
          </section>
        )}

        {/* ======================== ABOUT PAGE ======================== */}
        {page === 'about' && (
          <section className="max-w-5xl mx-auto px-6 py-12 space-y-10">
            <div className="space-y-3">
              <p className="text-xs font-medium text-purple-800">About {cms.schoolName}</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 text-balance">
                {cms.aboutHeading}
              </h1>
              <p className="text-base text-slate-600 leading-relaxed">{cms.aboutBody}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2">
                <h2 className="text-base font-bold text-blue-950">Our Mission</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{cms.missionStatement}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2">
                <h2 className="text-base font-bold text-purple-950">Our Vision</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{cms.visionStatement}</p>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-bold text-slate-950">Administrative Offices</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[cms.offices.riyadh, cms.offices.kano].map((off) => (
                  <div key={off.city} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                    <div className="text-xs font-medium text-purple-800">{off.country}</div>
                    <h3 className="text-lg font-bold text-slate-900">{off.city} Office</h3>
                    <p className="text-sm text-slate-600">{off.address}</p>
                    <div className="text-xs text-slate-600 pt-2 space-y-1 font-mono">
                      <div>Phone: {off.phone}</div>
                      <div>Email: {off.email}</div>
                      <div>Hours: {off.hours}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ======================== ACADEMIC CALENDAR ======================== */}
        {page === 'calendar' && (
          <section className="max-w-5xl mx-auto px-6 py-12 space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-purple-800">
                {cms.currentSession} Academic Session · {cms.currentTerm}
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">Academic Calendar</h1>
            </div>
            <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl">
              {cms.calendarItems.map((item) => (
                <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-4">
                    <Calendar className="w-5 h-5 text-blue-800 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {item.term} · {item.category}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-xs font-semibold text-blue-950 tabular-nums">
                    {formatDateShort(item.date)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ======================== NEWS & EVENTS ======================== */}
        {page === 'news' && (
          <section className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-5">
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">News &amp; Announcements</h1>
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl px-6">
                {cms.newsItems.map((n) => (
                  <article key={n.id} className="py-5 space-y-2">
                    <div className="text-xs text-slate-500">
                      {n.category} · <span className="font-mono tabular-nums">{formatDateShort(n.date)}</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{n.title}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{n.summary}</p>
                  </article>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5 space-y-5">
              <h2 className="text-2xl font-bold text-slate-950">Upcoming School Events</h2>
              <div className="space-y-4">
                {cms.events.map((evt) => (
                  <div key={evt.id} className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2">
                    <div className="text-xs font-mono text-purple-800 tabular-nums">
                      {formatDateShort(evt.date)} · {evt.time}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{evt.title}</h3>
                    <div className="text-xs text-slate-500">{evt.location}</div>
                    <p className="text-sm text-slate-600 leading-relaxed">{evt.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ======================== FAQ PAGE ======================== */}
        {page === 'faq' && (
          <section className="max-w-4xl mx-auto px-6 py-12 space-y-6">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">Frequently Asked Questions</h1>
            <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl px-6">
              {cms.faqs.map((faq) => (
                <div key={faq.id} className="py-5 space-y-2">
                  <h2 className="text-base font-bold text-slate-900">{faq.question}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ======================== CONTACT PAGE ======================== */}
        {page === 'contact' && (
          <section className="max-w-6xl mx-auto px-6 py-12 space-y-10">
            <div className="space-y-2">
              <p className="text-xs font-medium text-purple-800">Riyadh, Saudi Arabia · Kano, Nigeria</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
                Contact SNCL ACADEMY
              </h1>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-5">
                {[cms.offices.riyadh, cms.offices.kano].map((off) => (
                  <div key={off.city} className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-blue-950">
                      <MapPin className="w-4 h-4 text-blue-800" />
                      {off.city}, {off.country}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{off.address}</p>
                    <div className="text-xs text-slate-700 pt-2 space-y-1 font-mono">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        {off.phone}
                      </div>
                      <div>{off.email}</div>
                      <div className="text-slate-500 font-sans">{off.hours}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                <h2 className="text-lg font-bold text-slate-900 mb-4">Send an Inquiry</h2>
                {contactError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {contactError}
                  </div>
                )}
                {contactNotice && (
                  <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                    {contactNotice}
                  </div>
                )}
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={contactForm.fullName}
                        onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Email Address *</label>
                      <input
                        type="email"
                        required
                        value={contactForm.email}
                        onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Route to Office</label>
                      <select
                        value={contactForm.office}
                        onChange={(e) => setContactForm({ ...contactForm, office: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="riyadh">Riyadh Office (Saudi Arabia)</option>
                        <option value="kano">Kano Office (Nigeria)</option>
                        <option value="general">General Admissions Desk</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
                      <input
                        type="text"
                        required
                        value={contactForm.subject}
                        onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Message *</label>
                    <textarea
                      required
                      rows={4}
                      value={contactForm.message}
                      onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                  >
                    Submit Message
                  </button>
                </form>
              </div>
            </div>
          </section>
        )}

        {/* ======================== PRIVACY POLICY ======================== */}
        {page === 'privacy' && (
          <section className="max-w-4xl mx-auto px-6 py-12 space-y-5 text-sm text-slate-700 leading-relaxed">
            <h1 className="text-3xl font-extrabold text-slate-950">Privacy &amp; Child Protection Policy</h1>
            <p>
              SNCL ACADEMY collects only data strictly necessary for admissions, child safety, tuition verification, and delivery of the Nigerian National Curriculum (KG1–SSS3), honoring applicable Nigerian Data Protection Act (NDPA) and Saudi Personal Data Protection Law (PDPL) principles.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">1. Classroom Isolation &amp; Student Privacy</h2>
            <p>
              Students are isolated by server-side access rules to their own enrolled class level. Learners cannot inspect other classes, private profiles, guardian telephone numbers, financial ledgers, or another learner’s grades and documents.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">2. Supporting Documents &amp; Payment Receipts</h2>
            <p>
              Uploaded birth certificates, report cards, and bank transfer receipts are stored privately outside public web directories and accessible only to verified Admissions, Finance, and Super Admin officers.
            </p>
          </section>
        )}

        {/* ======================== TERMS & CONDITIONS ======================== */}
        {page === 'terms' && (
          <section className="max-w-4xl mx-auto px-6 py-12 space-y-5 text-sm text-slate-700 leading-relaxed">
            <h1 className="text-3xl font-extrabold text-slate-950">Terms &amp; Conditions</h1>
            <p>
              Enrolment at SNCL ACADEMY is governed by verifiable admissions approval, compliance with academic integrity standards, and settlement of published fees in Nigerian Naira (₦).
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">1. Registration Fee &amp; Tuition Separation</h2>
            <p>
              The ₦10,000 application registration fee covers administrative processing and is tracked separately from termly tuition. Admission approval issues a Student ID but does not grant access to live Google Meet lessons or curriculum materials until term tuition is verified by Finance.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">2. Official Academic Records &amp; Certificates</h2>
            <p>
              Transcripts, report cards, and completion certificates are issued solely from verified academic records upon authorization by the School Registry and carry tamper-evident verification codes.
            </p>
          </section>
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={LOGO_URL}
                alt="SNCL ACADEMY Logo"
                className="w-10 h-10 object-contain shrink-0 bg-white rounded-md p-0.5"
              />
              <div className="text-base font-extrabold text-white tracking-tight">{cms.schoolName}</div>
            </div>
            <p className="text-slate-400 leading-relaxed">{cms.tagline}</p>
            <p className="text-slate-500">
              Serving Africa, Saudi Arabia &amp; Arab Nations
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-white">Academics</div>
            <div className="flex flex-col gap-1.5 items-start">
              <button type="button" onClick={() => navigateTo('programmes')} className="hover:text-white cursor-pointer">
                Programmes (KG1–SSS3)
              </button>
              <button type="button" onClick={() => navigateTo('about')} className="hover:text-white cursor-pointer">
                About SNCL ACADEMY
              </button>
              <button type="button" onClick={() => navigateTo('calendar')} className="hover:text-white cursor-pointer">
                Academic Calendar
              </button>
              <button type="button" onClick={() => navigateTo('news')} className="hover:text-white cursor-pointer">
                News &amp; Events
              </button>
              <button type="button" onClick={() => navigateTo('faq')} className="hover:text-white cursor-pointer">
                Frequently Asked Questions
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-white">Admissions &amp; Governance</div>
            <div className="flex flex-col gap-1.5 items-start">
              <button type="button" onClick={() => navigateTo('admissions')} className="hover:text-white cursor-pointer">
                Online Application
              </button>
              <button type="button" onClick={() => navigateTo('tuition')} className="hover:text-white cursor-pointer">
                Tuition &amp; Fee Schedule
              </button>
              <button type="button" onClick={onOpenCareers} className="hover:text-white cursor-pointer">
                Teacher &amp; Staff Vacancies
              </button>
              <button type="button" onClick={() => navigateTo('privacy')} className="hover:text-white cursor-pointer">
                Privacy &amp; Child Protection
              </button>
              <button type="button" onClick={() => navigateTo('terms')} className="hover:text-white cursor-pointer">
                Terms &amp; Conditions
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-white">Secure Portals</div>
            <div className="flex flex-col gap-1.5 items-start">
              <button type="button" onClick={() => onOpenAuth('student')} className="hover:text-white cursor-pointer">
                Student Portal Login
              </button>
              <button type="button" onClick={() => onOpenAuth('staff')} className="hover:text-white cursor-pointer">
                Teacher &amp; Staff Login
              </button>
              <button type="button" onClick={onOpenCareers} className="hover:text-white cursor-pointer">
                Careers (Email &amp; Password Only)
              </button>
              <button type="button" onClick={() => onOpenAuth('super_admin')} className="hover:text-white cursor-pointer">
                Super Admin Login
              </button>
              <button type="button" onClick={() => onOpenAuth('activate')} className="hover:text-white cursor-pointer">
                Activate Account / Invitation
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800 px-6 py-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>© {new Date().getFullYear()} SNCL ACADEMY. Independent Virtual School Platform.</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              Africa · Saudi Arabia · Arab Nations
            </span>
          </div>
        </div>
      </footer>

      <PrintableDocumentModal
        document={null}
        blankApplicationForm={showBlankFormModal}
        cms={cms}
        onClose={() => setShowBlankFormModal(false)}
      />
    </div>
  );
};
