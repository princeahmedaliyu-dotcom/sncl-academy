export type UserRole =
  | 'primary_super_admin'
  | 'super_admin'
  | 'school_admin'
  | 'admissions_officer'
  | 'finance_officer'
  | 'academic_admin'
  | 'teacher'
  | 'student'
  | 'applicant'
  | 'staff';

export type EducationSection =
  | 'Kindergarten'
  | 'Primary'
  | 'Junior Secondary'
  | 'Senior Secondary';

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'awaiting_registration_payment'
  | 'payment_under_review'
  | 'payment_rejected'
  | 'under_admissions_review'
  | 'additional_info_required'
  | 'approved'
  | 'rejected'
  | 'withdrawn';

export type PaymentType = 'registration_fee' | 'tuition_fee' | 'other_charge';
export type PaymentStatus = 'submitted' | 'under_review' | 'verified' | 'rejected' | 'reversed';
export type TuitionStatus = 'unpaid' | 'payment_under_review' | 'partial' | 'verified' | 'scholarship_approved';

export interface ClassLevel {
  id: string;
  code: string;
  name: string;
  section: EducationSection;
  displayOrder: number;
  termTuitionNgn: number;
  ageRange: string;
  description: string;
}

export interface SchemeWeek {
  term: 'First Term' | 'Second Term' | 'Third Term';
  week: number;
  topic: string;
  subtopics: string[];
}

export interface Subject {
  id: string;
  classLevelId: string;
  code: string;
  title: string;
  category: 'Core' | 'STEM' | 'Humanities' | 'Languages' | 'Pre-Vocational' | 'Business' | 'Early Years';
  nerdcSource: string;
  curriculumVersion: string;
  overview: string;
  learningObjectives: string[];
  schemeOfWork: SchemeWeek[];
  assessmentCriteria: string;
  recommendedReading: string[];
  teacherUserId?: string;
  teacherName?: string;
}

export interface CurriculumResource {
  id: string;
  subjectId: string;
  classLevelId: string;
  term: 'First Term' | 'Second Term' | 'Third Term';
  weekNumber: number;
  title: string;
  resourceType: 'lesson_note' | 'pdf' | 'video' | 'practice_exercise' | 'revision_guide' | 'teacher_resource';
  content: string;
  sourceAttribution: string;
  versionLabel: string;
  uploadId?: string;
  fileName?: string;
  status: 'draft' | 'published' | 'archived';
  createdBy: string;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  staffIdCode?: string;
  staffPosition?: string;
  department?: string;
  phone?: string;
  passportPhotoUploadId?: string;
  hasPassportPhoto?: boolean;
  emailVerified: boolean;
  mfaEnabled: boolean;
  status: 'pending_activation' | 'active' | 'suspended' | 'archived';
  assignedClassIds: string[];
  assignedSubjectIds: string[];
  permissions: string[];
  createdAt: string;
}

export interface UploadedFileMeta {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  label: string;
  uploadedAt: string;
}

export interface ApplicationNote {
  id: string;
  authorName: string;
  authorRole: string;
  note: string;
  createdAt: string;
}

export interface AdmissionApplication {
  id: string;
  referenceNumber: string;
  applicantFullName: string;
  dateOfBirth: string;
  gender: string;
  nationality: string;
  email: string;
  phone: string;
  residentialAddress: string;
  guardianName: string;
  guardianRelationship: string;
  guardianEmail: string;
  guardianPhone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  previousSchool: string;
  intendedClassId: string;
  educationalHistory: string;
  consentAccepted: boolean;
  status: ApplicationStatus;
  passportPhotoUploadId?: string;
  documents: UploadedFileMeta[];
  internalNotes: ApplicationNote[];
  studentIdCode?: string;
  activationToken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  userId: string;
  studentIdCode: string;
  fullName: string;
  email: string;
  applicationId?: string;
  classLevelId: string;
  academicSessionId: string;
  guardianName: string;
  guardianEmail: string;
  guardianPhone: string;
  emergencyContactPhone?: string;
  dateOfBirth?: string;
  nationality?: string;
  passportPhotoUploadId?: string;
  hasPassportPhoto?: boolean;
  registrationFeeVerified?: boolean;
  admissionStatus: 'approved' | 'enrolled' | 'graduated' | 'withdrawn';
  tuitionFeeNgn: number;
  discountNgn: number;
  scholarshipNote?: string;
  paidNgn: number;
  tuitionStatus: TuitionStatus;
  learningAccessEnabled: boolean;
  completedResourceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  paymentType: PaymentType;
  referenceCode: string;
  payerName: string;
  payerEmail: string;
  applicationId?: string;
  applicationRef?: string;
  studentId?: string;
  studentIdCode?: string;
  amountNgn: number;
  currency: string;
  paymentMethod: string;
  evidenceUploadId?: string;
  evidenceFileName?: string;
  status: PaymentStatus;
  reviewedBy?: string;
  reviewNotes?: string;
  receiptNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LiveLesson {
  id: string;
  title: string;
  classLevelId: string;
  subjectId: string;
  subjectTitle: string;
  teacherUserId: string;
  teacherName: string;
  scheduledStart: string;
  durationMinutes: number;
  meetingLink: string;
  meetingProvider: 'google_meet';
  description: string;
  status: 'scheduled' | 'live' | 'completed' | 'rescheduled' | 'cancelled';
  attendance: Array<{ studentId: string; studentName: string; present: boolean; markedAt: string }>;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  marks: number;
}

export interface Assessment {
  id: string;
  classLevelId: string;
  subjectId: string;
  subjectTitle: string;
  teacherUserId: string;
  teacherName: string;
  title: string;
  assessmentType: 'assignment' | 'quiz' | 'continuous_assessment' | 'examination';
  instructions: string;
  dueDate: string;
  maxScore: number;
  weightPercent: number;
  questions: QuizQuestion[];
  createdAt: string;
}

export interface Submission {
  id: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  studentIdCode: string;
  responseText: string;
  selectedAnswers: number[];
  score: number | null;
  feedback: string;
  status: 'submitted' | 'auto_graded' | 'graded' | 'released';
  gradedBy?: string;
  submittedAt: string;
  gradedAt?: string;
}

export interface AcademicResult {
  id: string;
  studentId: string;
  studentName: string;
  studentIdCode: string;
  classLevelId: string;
  subjectId: string;
  subjectTitle: string;
  academicSession: string;
  term: 'First Term' | 'Second Term' | 'Third Term';
  caScore: number;
  examScore: number;
  totalScore: number;
  grade: string;
  remark: string;
  teacherComment: string;
  status: 'draft' | 'approved' | 'released';
  updatedAt: string;
}

export interface OfficialDocument {
  id: string;
  documentNumber: string;
  verificationCode: string;
  documentType:
    | 'admission_letter'
    | 'student_id_card'
    | 'fee_receipt'
    | 'payment_statement'
    | 'term_report_card'
    | 'annual_report_card'
    | 'transcript'
    | 'completion_certificate';
  studentId: string;
  studentName: string;
  studentIdCode: string;
  classLevelId: string;
  title: string;
  status: 'pending_approval' | 'approved' | 'revoked';
  approvedBy?: string;
  academicSession: string;
  summaryText: string;
  version: number;
  issuedAt?: string;
  createdAt: string;
}

export interface ClassAnnouncement {
  id: string;
  classLevelId: string;
  subjectId?: string;
  authorName: string;
  authorRole: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface ForumPost {
  id: string;
  classLevelId: string;
  subjectId: string;
  authorUserId: string;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  studentId: string;
  studentName: string;
  classLevelId: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  reply?: string;
  createdAt: string;
}

export interface StaffInvitation {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  staffPosition?: string;
  department?: string;
  phone?: string;
  passportPhotoUploadId?: string;
  assignedClassIds: string[];
  token: string;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
  createdAt: string;
}

export interface EmailNotificationLog {
  id: string;
  recipientEmail: string;
  subject: string;
  bodyPreview: string;
  eventType: string;
  deliveryStatus: 'queued_local_log' | 'provider_configured_sent';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface CmsContent {
  schoolName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroNotice: string;
  aboutHeading: string;
  aboutBody: string;
  missionStatement: string;
  visionStatement: string;
  registrationFeeNgn: number;
  paymentInstructions: string;
  bankAccountName: string;
  bankName: string;
  bankAccountNumber: string;
  currentSession: string;
  currentTerm: 'First Term' | 'Second Term' | 'Third Term';
  promotionPassMark: number;
  offices: {
    riyadh: { city: string; country: string; address: string; phone: string; email: string; hours: string };
    kano: { city: string; country: string; address: string; phone: string; email: string; hours: string };
  };
  calendarItems: Array<{ id: string; date: string; term: string; title: string; category: string }>;
  newsItems: Array<{ id: string; date: string; title: string; summary: string; category: string }>;
  events: Array<{ id: string; date: string; time: string; title: string; location: string; description: string }>;
  faqs: Array<{ id: string; question: string; answer: string }>;
  documentTemplates: {
    letterheadSubtitle: string;
    principalName: string;
    principalTitle: string;
    registrarName: string;
    footerDisclaimer: string;
  };
}

export interface JobVacancy {
  id: string;
  title: string;
  department: 'Kindergarten & Early Years' | 'Primary' | 'Junior Secondary' | 'Senior Secondary' | 'Adult Education' | 'Administration' | 'Technology & Support';
  employmentType: 'Full-Time Remote' | 'Part-Time Remote' | 'Flexible / Evening Cohort' | 'Hybrid (Riyadh / Remote)' | 'Hybrid (Kano / Remote)';
  location: string;
  subjects: string[];
  languagesRequired: string;
  compensationRange: string;
  deadline: string;
  summary: string;
  requirements: string[];
  status: 'open' | 'closed';
  postedAt: string;
}

export interface VacancyApplication {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  applicantUserId: string;
  applicantEmail: string;
  fullName: string;
  phone: string;
  countryCity: string;
  highestQualification: string;
  yearsExperience: number;
  subjectsOffered: string;
  coverNote: string;
  cvUploadId?: string;
  cvFileName?: string;
  status: 'submitted' | 'under_review' | 'shortlisted' | 'interview_invited' | 'accepted' | 'declined';
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IdCardPayload {
  cardType: 'student' | 'staff';
  idCode: string;
  fullName: string;
  subtitle: string;
  departmentOrSession: string;
  secondaryLabel: string;
  email: string;
  phone?: string;
  emergencyContact?: string;
  nationalityOrLocation?: string;
  assignedClasses?: string;
  issuedAt: string;
  validThru: string;
  verificationCode: string;
  statusLabel: string;
  photoDataUrl?: string | null;
}

