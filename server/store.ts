import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { CLASS_LEVELS, INITIAL_CMS_CONTENT, buildSeedSubjectsAndResources } from '../src/shared/curriculumSeed.ts';
import type {
  AcademicResult,
  AdmissionApplication,
  Assessment,
  AuditLogEntry,
  ClassAnnouncement,
  ClassLevel,
  CmsContent,
  CurriculumResource,
  EmailNotificationLog,
  ForumPost,
  JobVacancy,
  LiveLesson,
  OfficialDocument,
  PaymentRecord,
  SafeUser,
  StaffInvitation,
  StudentProfile,
  Subject,
  Submission,
  SupportTicket,
  UserRole,
  VacancyApplication,
} from '../src/shared/types.ts';

export const DESIGNATED_SUPER_ADMIN_EMAILS = [
  'aliyugentleahmed@gmail.com',
  'alyugentleahmed@gmail.com',
  'snclglobalacademy@gmail.com',
] as const;

export interface StoredUser extends SafeUser {
  passwordHash: string | null;
  mfaSecret?: string;
  activationToken?: string;
  activationExpiresAt?: string;
  resetToken?: string;
  resetExpiresAt?: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  email: string;
  role: UserRole;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  userAgent?: string;
}

export interface StoredUpload {
  id: string;
  storedFileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  ownerUserId?: string;
  applicationId?: string;
  visibility: 'public' | 'private';
  uploadedAt: string;
}

export interface ContactMessage {
  id: string;
  fullName: string;
  email: string;
  office: 'riyadh' | 'kano' | 'general';
  subject: string;
  message: string;
  createdAt: string;
}

export interface DatabaseState {
  version: number;
  users: StoredUser[];
  sessions: StoredSession[];
  invitations: StaffInvitation[];
  classLevels: ClassLevel[];
  subjects: Subject[];
  resources: CurriculumResource[];
  applications: AdmissionApplication[];
  students: StudentProfile[];
  payments: PaymentRecord[];
  liveLessons: LiveLesson[];
  assessments: Assessment[];
  submissions: Submission[];
  results: AcademicResult[];
  documents: OfficialDocument[];
  announcements: ClassAnnouncement[];
  forumPosts: ForumPost[];
  supportTickets: SupportTicket[];
  emailLogs: EmailNotificationLog[];
  auditLogs: AuditLogEntry[];
  uploads: StoredUpload[];
  contactMessages: ContactMessage[];
  vacancies: JobVacancy[];
  vacancyApplications: VacancyApplication[];
  cms: CmsContent;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'sncl-academy.db.json');

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSecureToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function defaultStaffPositionForRole(role: UserRole): { position: string; department: string } {
  switch (role) {
    case 'primary_super_admin':
      return { position: 'Primary Super Administrator', department: 'Executive Governance' };
    case 'super_admin':
      return { position: 'Super Administrator', department: 'Executive Governance' };
    case 'school_admin':
      return { position: 'School Administrator', department: 'Administration & Operations' };
    case 'admissions_officer':
      return { position: 'Admissions Officer', department: 'Admissions & Registry' };
    case 'finance_officer':
      return { position: 'Finance & Verification Officer', department: 'Bursary & Accounts' };
    case 'academic_admin':
      return { position: 'Academic Administrator', department: 'Academic Affairs' };
    case 'teacher':
      return { position: 'Virtual Educator / Facilitator', department: 'Academic Faculty' };
    default:
      return { position: 'Authorized Academy Staff', department: 'Administration' };
  }
}

export function generateStaffIdCode(existingUsers: StoredUser[]): string {
  const year = new Date().getFullYear();
  const count = existingUsers.filter((u) => u.staffIdCode).length + 1;
  let seq = count;
  let candidate = `SNCL-STF-${year}-${String(seq).padStart(4, '0')}`;
  const taken = new Set(existingUsers.map((u) => u.staffIdCode).filter(Boolean));
  while (taken.has(candidate)) {
    seq += 1;
    candidate = `SNCL-STF-${year}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export function toSafeUser(user: StoredUser): SafeUser {
  const defaults = defaultStaffPositionForRole(user.role);
  const isStaff = user.role !== 'student' && user.role !== 'applicant';
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    staffIdCode: isStaff ? user.staffIdCode : undefined,
    staffPosition: isStaff ? (user.staffPosition || defaults.position) : undefined,
    department: isStaff ? (user.department || defaults.department) : undefined,
    phone: user.phone,
    passportPhotoUploadId: user.passportPhotoUploadId,
    hasPassportPhoto: Boolean(user.passportPhotoUploadId),
    emailVerified: user.emailVerified,
    mfaEnabled: user.mfaEnabled,
    status: user.status,
    assignedClassIds: user.assignedClassIds,
    assignedSubjectIds: user.assignedSubjectIds,
    permissions: user.permissions,
    createdAt: user.createdAt,
  };
}

export function getDefaultPermissionsForRole(role: UserRole): string[] {
  switch (role) {
    case 'primary_super_admin':
    case 'super_admin':
      return ['*'];
    case 'school_admin':
      return ['admissions:manage', 'students:manage', 'curriculum:manage', 'cms:manage', 'documents:approve', 'audit:read'];
    case 'admissions_officer':
      return ['admissions:manage', 'students:read'];
    case 'finance_officer':
      return ['finance:manage', 'students:read', 'documents:receipts'];
    case 'academic_admin':
      return ['curriculum:manage', 'academics:manage', 'documents:approve', 'students:read'];
    case 'teacher':
      return ['classes:assigned', 'assessments:manage', 'lessons:manage', 'attendance:manage', 'grades:submit'];
    case 'student':
      return ['student:self'];
    case 'applicant':
      return ['recruitment:apply'];
    default:
      return ['staff:basic'];
  }
}

export function createSeedVacancies(): JobVacancy[] {
  return [
    {
      id: 'vac-math-phy-sr',
      title: 'Senior Mathematics & Physics Virtual Educator',
      department: 'Senior Secondary',
      employmentType: 'Full-Time Remote',
      location: 'Remote (AST / WAT Time Zones)',
      subjects: ['General Mathematics', 'Physics', 'Data Processing'],
      languagesRequired: 'English (Arabic fluency an advantage)',
      compensationRange: 'Competitive · Negotiable in NGN / SAR',
      deadline: '2027-02-28',
      summary:
        'Deliver engaging live virtual lessons for SSS1–SSS3 teenagers and adult learners preparing for WAEC, NECO, and international STEM readiness from home.',
      requirements: [
        'B.Ed / B.Sc in Mathematics, Physics, Engineering, or related field',
        'Minimum 2 years teaching experience (online teaching experience preferred)',
        'Reliable high-speed internet and quiet home teaching setup',
        'Warm, patient communication across diverse African and Arab classrooms',
      ],
      status: 'open',
      postedAt: '2026-12-20T09:00:00.000Z',
    },
    {
      id: 'vac-ecce-bilingual',
      title: 'Early Years & Kindergarten Online Facilitator (KG1–KG3)',
      department: 'Kindergarten & Early Years',
      employmentType: 'Part-Time Remote',
      location: 'Remote — Saudi Arabia, Gulf & Africa',
      subjects: ['Early Literacy & Phonics', 'Early Numeracy', 'Social Habits'],
      languagesRequired: 'English & Arabic preferred',
      compensationRange: 'Competitive · Monthly Retainer',
      deadline: '2027-02-20',
      summary:
        'Guide young children (ages 3–6) in interactive phonics, counting, stories, and home-based learning routines with parent partnership.',
      requirements: [
        'Diploma or degree in Early Childhood Education / Primary Education',
        'Demonstrated warmth and energy leading short virtual sessions for young children',
        'Ability to collaborate with mothers and guardians supporting home study',
      ],
      status: 'open',
      postedAt: '2026-12-22T09:00:00.000Z',
    },
    {
      id: 'vac-adult-eng-dig',
      title: 'Adult Education — English & Digital Literacy Instructor',
      department: 'Adult Education',
      employmentType: 'Flexible / Evening Cohort',
      location: 'Remote (Evening AST / WAT)',
      subjects: ['English Language', 'Digital Citizenship', 'Study Skills'],
      languagesRequired: 'English & Arabic (or French)',
      compensationRange: 'Per-Cohort Stipend / Competitive',
      deadline: '2027-03-10',
      summary:
        'Support adult learners across Saudi Arabia, Arab nations, and Africa who are studying from home to complete secondary education and build digital workplace fluency.',
      requirements: [
        'Bachelor’s degree in English, Education, Communications, or IT',
        'Experience mentoring adult or returning learners online',
        'Strong empathy for students overcoming barriers to physical classroom attendance',
      ],
      status: 'open',
      postedAt: '2026-12-26T09:00:00.000Z',
    },
    {
      id: 'vac-riyadh-coord',
      title: 'Admissions & Student Welfare Coordinator (Riyadh / Remote)',
      department: 'Administration',
      employmentType: 'Hybrid (Riyadh / Remote)',
      location: 'Riyadh, Saudi Arabia (or Remote)',
      subjects: ['Admissions Support', 'Parent Liaison'],
      languagesRequired: 'Arabic & English required',
      compensationRange: 'Competitive · Full-Time',
      deadline: '2027-02-15',
      summary:
        'Coordinate incoming applications from families across Saudi Arabia and Arab nations, verify enrollment readiness, and assist learners settling into virtual classes.',
      requirements: [
        'Degree in Administration, Education Management, or Communications',
        'Bilingual fluency in spoken and written Arabic and English',
        'Strong record-keeping, confidentiality, and family-service orientation',
      ],
      status: 'open',
      postedAt: '2026-12-27T09:00:00.000Z',
    },
  ];
}

export function computeNigerianGrade(total: number): { grade: string; remark: string } {
  if (total >= 75) return { grade: 'A1', remark: 'Excellent' };
  if (total >= 70) return { grade: 'B2', remark: 'Very Good' };
  if (total >= 65) return { grade: 'B3', remark: 'Good' };
  if (total >= 60) return { grade: 'C4', remark: 'Credit' };
  if (total >= 55) return { grade: 'C5', remark: 'Credit' };
  if (total >= 50) return { grade: 'C6', remark: 'Credit' };
  if (total >= 45) return { grade: 'D7', remark: 'Pass' };
  if (total >= 40) return { grade: 'E8', remark: 'Pass' };
  return { grade: 'F9', remark: 'Needs Improvement' };
}

function createInitialDatabase(): DatabaseState {
  const now = new Date().toISOString();
  const { subjects, resources } = buildSeedSubjectsAndResources();

  // Designated Super Admin accounts start WITHOUT a password until verified/claimed
  // (or authenticated via server-side SUPER_ADMIN_PASSCODE env override).
  const users: StoredUser[] = [
    {
      id: 'usr-sa-primary-0',
      email: 'aliyugentleahmed@gmail.com',
      fullName: 'Aliyu Ahmed (Primary Super Admin)',
      role: 'primary_super_admin',
      passwordHash: null,
      emailVerified: true,
      mfaEnabled: true,
      status: 'active',
      assignedClassIds: CLASS_LEVELS.map((c) => c.id),
      assignedSubjectIds: [],
      permissions: ['*'],
      createdAt: now,
    },
    {
      id: 'usr-sa-primary-1',
      email: 'alyugentleahmed@gmail.com',
      fullName: 'Ahmed Aliyu (Primary Super Admin)',
      role: 'primary_super_admin',
      passwordHash: null,
      emailVerified: true,
      mfaEnabled: true,
      status: 'active',
      assignedClassIds: CLASS_LEVELS.map((c) => c.id),
      assignedSubjectIds: [],
      permissions: ['*'],
      createdAt: now,
    },
    {
      id: 'usr-sa-primary-2',
      email: 'snclglobalacademy@gmail.com',
      fullName: 'SNCL Global Academy Office (Primary Super Admin)',
      role: 'primary_super_admin',
      passwordHash: null,
      emailVerified: true,
      mfaEnabled: true,
      status: 'active',
      assignedClassIds: CLASS_LEVELS.map((c) => c.id),
      assignedSubjectIds: [],
      permissions: ['*'],
      createdAt: now,
    },
    // Clearly labeled Development / Preview sandbox staff & student accounts
    {
      id: 'usr-admissions-dev',
      email: 'admissions@sncl.edu.ng',
      fullName: 'Hajiya Maryam Musa (Admissions Officer)',
      role: 'admissions_officer',
      passwordHash: hashPassword('Admissions#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: [],
      assignedSubjectIds: [],
      permissions: getDefaultPermissionsForRole('admissions_officer'),
      createdAt: now,
    },
    {
      id: 'usr-finance-dev',
      email: 'finance@sncl.edu.ng',
      fullName: 'Mallam Yusuf Garba (Finance Officer)',
      role: 'finance_officer',
      passwordHash: hashPassword('Finance#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: [],
      assignedSubjectIds: [],
      permissions: getDefaultPermissionsForRole('finance_officer'),
      createdAt: now,
    },
    {
      id: 'usr-teacher-math',
      email: 'teacher.math@sncl.edu.ng',
      fullName: 'Ustaz Ibrahim Danjuma',
      role: 'teacher',
      passwordHash: hashPassword('Teacher#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: ['JSS2', 'SSS1', 'PRI5'],
      assignedSubjectIds: ['JSS2-MTH', 'JSS2-BST', 'SSS1-MTH', 'SSS1-PHY', 'PRI5-MTH'],
      permissions: getDefaultPermissionsForRole('teacher'),
      createdAt: now,
    },
    {
      id: 'usr-teacher-eng',
      email: 'teacher.eng@sncl.edu.ng',
      fullName: 'Mrs. Amina Bello-Sadiq',
      role: 'teacher',
      passwordHash: hashPassword('Teacher#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: ['JSS2', 'SSS1', 'KG2'],
      assignedSubjectIds: ['JSS2-ENG', 'JSS2-NVE', 'SSS1-ENG', 'SSS1-CIV', 'KG2-LIT'],
      permissions: getDefaultPermissionsForRole('teacher'),
      createdAt: now,
    },
    {
      id: 'usr-student-paid',
      email: 'student.paid@sncl.edu.ng',
      fullName: 'Zainab Abdulkadir (Dev Preview)',
      role: 'student',
      passwordHash: hashPassword('Student#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: ['JSS2'],
      assignedSubjectIds: [],
      permissions: ['student:self'],
      createdAt: now,
    },
    {
      id: 'usr-student-unpaid',
      email: 'student.unpaid@sncl.edu.ng',
      fullName: 'Muhammad Sani (Dev Preview — Unpaid Gate)',
      role: 'student',
      passwordHash: hashPassword('Student#2026'),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: ['SSS1'],
      assignedSubjectIds: [],
      permissions: ['student:self'],
      createdAt: now,
    },
  ];

  const students: StudentProfile[] = [
    {
      id: 'stu-dev-1',
      userId: 'usr-student-paid',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      fullName: 'Zainab Abdulkadir (Dev Preview)',
      email: 'student.paid@sncl.edu.ng',
      classLevelId: 'JSS2',
      academicSessionId: '2026/2027',
      guardianName: 'Engr. Abdulkadir Lawal',
      guardianEmail: 'guardian.lawal@example.com',
      guardianPhone: '+966 55 102 3340',
      dateOfBirth: '2013-03-18',
      nationality: 'Nigerian / Riyadh Resident',
      registrationFeeVerified: true,
      admissionStatus: 'enrolled',
      tuitionFeeNgn: 125000,
      discountNgn: 0,
      paidNgn: 125000,
      tuitionStatus: 'verified',
      learningAccessEnabled: true,
      completedResourceIds: ['res-JSS2-MTH-w1'],
      createdAt: '2026-09-01T09:00:00.000Z',
      updatedAt: '2026-09-05T11:30:00.000Z',
    },
    {
      id: 'stu-dev-2',
      userId: 'usr-student-unpaid',
      studentIdCode: 'SNCL-2026-SSS1-0002',
      fullName: 'Muhammad Sani (Dev Preview — Unpaid Gate)',
      email: 'student.unpaid@sncl.edu.ng',
      classLevelId: 'SSS1',
      academicSessionId: '2026/2027',
      guardianName: 'Alhaji Sani Kura',
      guardianEmail: 'guardian.sani@example.com',
      guardianPhone: '+234 803 445 2190',
      dateOfBirth: '2011-07-09',
      nationality: 'Nigerian',
      registrationFeeVerified: true,
      admissionStatus: 'approved',
      tuitionFeeNgn: 155000,
      discountNgn: 0,
      paidNgn: 0,
      tuitionStatus: 'unpaid',
      learningAccessEnabled: false,
      completedResourceIds: [],
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
  ];

  const applications: AdmissionApplication[] = [
    {
      id: 'app-dev-1',
      referenceNumber: 'SNCL-APP-2026-1042',
      applicantFullName: 'Fatima Zahra Usman (Dev Sample)',
      dateOfBirth: '2014-05-14',
      gender: 'Female',
      nationality: 'Nigerian (Resident in Riyadh)',
      email: 'fatima.usman@example.com',
      phone: '+966 50 982 1104',
      residentialAddress: 'Al Yasmin District, Riyadh, Saudi Arabia',
      guardianName: 'Dr. Usman Shehu',
      guardianRelationship: 'Father',
      guardianEmail: 'usman.shehu@example.com',
      guardianPhone: '+966 50 982 1104',
      emergencyContactName: 'Hajiya Halima Shehu',
      emergencyContactPhone: '+966 50 982 1105',
      previousSchool: 'Al-Noor International Primary, Riyadh',
      intendedClassId: 'JSS1',
      educationalHistory: 'Completed Primary 6 with distinctions in Mathematics and English.',
      consentAccepted: true,
      status: 'payment_under_review',
      documents: [],
      internalNotes: [
        {
          id: 'note-1',
          authorName: 'System',
          authorRole: 'system',
          note: 'Sample development application awaiting Finance verification of ₦10,000 registration fee.',
          createdAt: '2026-12-28T09:15:00.000Z',
        },
      ],
      createdAt: '2026-12-28T09:00:00.000Z',
      updatedAt: '2026-12-28T09:15:00.000Z',
    },
    {
      id: 'app-dev-2',
      referenceNumber: 'SNCL-APP-2026-1043',
      applicantFullName: 'Abubakar Sadiq Bello (Dev Sample)',
      dateOfBirth: '2017-08-22',
      gender: 'Male',
      nationality: 'Nigerian',
      email: 'bello.family@example.com',
      phone: '+234 809 312 4401',
      residentialAddress: 'Tarauni GRA, Kano State, Nigeria',
      guardianName: 'Mallam Bello Kabir',
      guardianRelationship: 'Father',
      guardianEmail: 'bello.family@example.com',
      guardianPhone: '+234 809 312 4401',
      emergencyContactName: 'Mrs. Aisha Kabir',
      emergencyContactPhone: '+234 809 312 4402',
      previousSchool: 'Kano Capital Model Primary',
      intendedClassId: 'PRI4',
      educationalHistory: 'Completed Primary 3 (First position in class).',
      consentAccepted: true,
      status: 'under_admissions_review',
      documents: [],
      internalNotes: [
        {
          id: 'note-2',
          authorName: 'Mallam Yusuf Garba',
          authorRole: 'finance_officer',
          note: '₦10,000 registration fee verified. Ready for Admissions Officer decision.',
          createdAt: '2026-12-29T12:00:00.000Z',
        },
      ],
      createdAt: '2026-12-27T11:00:00.000Z',
      updatedAt: '2026-12-29T12:00:00.000Z',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-dev-1',
      paymentType: 'registration_fee',
      referenceCode: 'TRF-2026-884102',
      payerName: 'Dr. Usman Shehu',
      payerEmail: 'usman.shehu@example.com',
      applicationId: 'app-dev-1',
      applicationRef: 'SNCL-APP-2026-1042',
      amountNgn: 10000,
      currency: 'NGN',
      paymentMethod: 'Bank Transfer (Manual Verification)',
      status: 'under_review',
      createdAt: '2026-12-28T09:15:00.000Z',
      updatedAt: '2026-12-28T09:15:00.000Z',
    },
    {
      id: 'pay-dev-2',
      paymentType: 'registration_fee',
      referenceCode: 'TRF-2026-883519',
      payerName: 'Mallam Bello Kabir',
      payerEmail: 'bello.family@example.com',
      applicationId: 'app-dev-2',
      applicationRef: 'SNCL-APP-2026-1043',
      amountNgn: 10000,
      currency: 'NGN',
      paymentMethod: 'Bank Transfer (Manual Verification)',
      status: 'verified',
      reviewedBy: 'Mallam Yusuf Garba',
      reviewNotes: 'Confirmed on school bank statement.',
      receiptNumber: 'SNCL-RCP-2026-0018',
      createdAt: '2026-12-27T11:30:00.000Z',
      updatedAt: '2026-12-29T12:00:00.000Z',
    },
    {
      id: 'pay-dev-3',
      paymentType: 'tuition_fee',
      referenceCode: 'TUIT-2026-771204',
      payerName: 'Engr. Abdulkadir Lawal',
      payerEmail: 'guardian.lawal@example.com',
      studentId: 'stu-dev-1',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      amountNgn: 125000,
      currency: 'NGN',
      paymentMethod: 'Bank Transfer (Manual Verification)',
      status: 'verified',
      reviewedBy: 'Mallam Yusuf Garba',
      reviewNotes: 'Full First Term JSS2 tuition confirmed. Learning access enabled.',
      receiptNumber: 'SNCL-RCP-2026-0004',
      createdAt: '2026-09-04T14:20:00.000Z',
      updatedAt: '2026-09-05T11:30:00.000Z',
    },
  ];

  const liveLessons: LiveLesson[] = [
    {
      id: 'meet-dev-1',
      title: 'Algebraic Fractions & Linear Equations Clinic',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-MTH',
      subjectTitle: 'Mathematics',
      teacherUserId: 'usr-teacher-math',
      teacherName: 'Ustaz Ibrahim Danjuma',
      scheduledStart: '2027-01-04T09:00:00.000Z',
      durationMinutes: 50,
      meetingLink: 'https://meet.google.com/sncl-jss2-math',
      meetingProvider: 'google_meet',
      description: 'Live walkthrough of solving two-step linear equations with fractions and checking solutions.',
      status: 'scheduled',
      attendance: [{ studentId: 'stu-dev-1', studentName: 'Zainab Abdulkadir (Dev Preview)', present: true, markedAt: '2026-12-20T09:05:00.000Z' }],
      createdAt: '2026-12-28T10:00:00.000Z',
    },
    {
      id: 'meet-dev-2',
      title: 'Formal Letter Writing & Comprehension Summary',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-ENG',
      subjectTitle: 'English Studies',
      teacherUserId: 'usr-teacher-eng',
      teacherName: 'Mrs. Amina Bello-Sadiq',
      scheduledStart: '2027-01-05T11:00:00.000Z',
      durationMinutes: 45,
      meetingLink: 'https://meet.google.com/sncl-jss2-eng',
      meetingProvider: 'google_meet',
      description: 'Structuring formal correspondence and extracting main points from comprehension texts.',
      status: 'scheduled',
      attendance: [],
      createdAt: '2026-12-28T10:30:00.000Z',
    },
    {
      id: 'meet-dev-3',
      title: 'Kinematics: Velocity-Time Graphs & Equations of Motion',
      classLevelId: 'SSS1',
      subjectId: 'SSS1-PHY',
      subjectTitle: 'Physics',
      teacherUserId: 'usr-teacher-math',
      teacherName: 'Ustaz Ibrahim Danjuma',
      scheduledStart: '2027-01-05T13:00:00.000Z',
      durationMinutes: 60,
      meetingLink: 'https://meet.google.com/sncl-sss1-phy',
      meetingProvider: 'google_meet',
      description: 'Deriving uniform acceleration equations and interpreting velocity-time graph areas.',
      status: 'scheduled',
      attendance: [],
      createdAt: '2026-12-28T11:00:00.000Z',
    },
  ];

  const assessments: Assessment[] = [
    {
      id: 'asm-dev-1',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-MTH',
      subjectTitle: 'Mathematics',
      teacherUserId: 'usr-teacher-math',
      teacherName: 'Ustaz Ibrahim Danjuma',
      title: 'JSS2 First Term Quiz 1 — Indices & Linear Equations',
      assessmentType: 'quiz',
      instructions: 'Select the single best answer for each question. Objective questions are auto-marked immediately upon submission.',
      dueDate: '2027-01-12T23:59:00.000Z',
      maxScore: 20,
      weightPercent: 15,
      questions: [
        {
          id: 'q1',
          prompt: 'Simplify 2³ × 2⁴ using the laws of indices.',
          options: ['2⁷', '2¹²', '4⁷', '4¹²'],
          correctIndex: 0,
          marks: 5,
        },
        {
          id: 'q2',
          prompt: 'Solve for x: 3x - 7 = 14',
          options: ['x = 5', 'x = 7', 'x = 9', 'x = 21'],
          correctIndex: 1,
          marks: 5,
        },
        {
          id: 'q3',
          prompt: 'What is the value of 5⁰ + 3²?',
          options: ['9', '10', '14', '6'],
          correctIndex: 1,
          marks: 5,
        },
        {
          id: 'q4',
          prompt: 'Expand 4(2y - 3).',
          options: ['8y - 3', '6y - 12', '8y - 12', '8y + 12'],
          correctIndex: 2,
          marks: 5,
        },
      ],
      createdAt: '2026-12-20T08:00:00.000Z',
    },
    {
      id: 'asm-dev-2',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-ENG',
      subjectTitle: 'English Studies',
      teacherUserId: 'usr-teacher-eng',
      teacherName: 'Mrs. Amina Bello-Sadiq',
      title: 'Written Assignment — Formal Letter to the School Librarian',
      assessmentType: 'assignment',
      instructions: 'Write a structured 200-word formal letter requesting three NERDC science reference books for the virtual JSS2 reading shelf.',
      dueDate: '2027-01-15T23:59:00.000Z',
      maxScore: 20,
      weightPercent: 15,
      questions: [],
      createdAt: '2026-12-22T09:00:00.000Z',
    },
  ];

  const results: AcademicResult[] = [
    {
      id: 'res-grade-1',
      studentId: 'stu-dev-1',
      studentName: 'Zainab Abdulkadir (Dev Preview)',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-MTH',
      subjectTitle: 'Mathematics',
      academicSession: '2026/2027',
      term: 'First Term',
      caScore: 34,
      examScore: 52,
      totalScore: 86,
      grade: 'A1',
      remark: 'Excellent',
      teacherComment: 'Consistent analytical reasoning and timely submission of class exercises.',
      status: 'released',
      updatedAt: '2026-12-18T14:00:00.000Z',
    },
    {
      id: 'res-grade-2',
      studentId: 'stu-dev-1',
      studentName: 'Zainab Abdulkadir (Dev Preview)',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-ENG',
      subjectTitle: 'English Studies',
      academicSession: '2026/2027',
      term: 'First Term',
      caScore: 31,
      examScore: 48,
      totalScore: 79,
      grade: 'A1',
      remark: 'Excellent',
      teacherComment: 'Strong comprehension mastery and well-organized written expression.',
      status: 'released',
      updatedAt: '2026-12-18T14:05:00.000Z',
    },
  ];

  const documents: OfficialDocument[] = [
    {
      id: 'doc-dev-1',
      documentNumber: 'SNCL-ADM-2026-0001',
      verificationCode: 'VRF-SNCL-98A4C2',
      documentType: 'admission_letter',
      studentId: 'stu-dev-1',
      studentName: 'Zainab Abdulkadir (Dev Preview)',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      classLevelId: 'JSS2',
      title: 'Official Offer of Admission — Junior Secondary 2 (JSS2)',
      status: 'approved',
      approvedBy: 'Hajiya Maryam Musa (Admissions Officer)',
      academicSession: '2026/2027',
      summaryText: 'This certifies that Zainab Abdulkadir has been admitted to Junior Secondary 2 (JSS2) at SNCL ACADEMY for the 2026/2027 Academic Session under Student ID SNCL-2026-JSS2-0001.',
      version: 1,
      issuedAt: '2026-09-01T10:00:00.000Z',
      createdAt: '2026-09-01T09:30:00.000Z',
    },
    {
      id: 'doc-dev-2',
      documentNumber: 'SNCL-RPT-2026-0001',
      verificationCode: 'VRF-SNCL-71D9E5',
      documentType: 'term_report_card',
      studentId: 'stu-dev-1',
      studentName: 'Zainab Abdulkadir (Dev Preview)',
      studentIdCode: 'SNCL-2026-JSS2-0001',
      classLevelId: 'JSS2',
      title: '2026/2027 First Term Verified Academic Report Card',
      status: 'approved',
      approvedBy: 'Dr. Sadiq Abdullahi',
      academicSession: '2026/2027',
      summaryText: 'Average Score: 82.5% · Overall Standing: Distinction · Promotion Status: On Track.',
      version: 1,
      issuedAt: '2026-12-18T15:00:00.000Z',
      createdAt: '2026-12-18T14:30:00.000Z',
    },
    {
      id: 'doc-dev-3',
      documentNumber: 'SNCL-ID-2026-0002',
      verificationCode: 'VRF-SNCL-44F0B1',
      documentType: 'student_id_card',
      studentId: 'stu-dev-2',
      studentName: 'Muhammad Sani (Dev Preview — Unpaid Gate)',
      studentIdCode: 'SNCL-2026-SSS1-0002',
      classLevelId: 'SSS1',
      title: 'Digital Student Identification Card — SSS1',
      status: 'pending_approval',
      academicSession: '2026/2027',
      summaryText: 'Awaiting Super Admin approval following admission provisioning for SSS1.',
      version: 1,
      createdAt: '2026-12-20T10:30:00.000Z',
    },
  ];

  const announcements: ClassAnnouncement[] = [
    {
      id: 'ann-1',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-MTH',
      authorName: 'Ustaz Ibrahim Danjuma',
      authorRole: 'teacher',
      title: 'First Term Revision Worksheet & Quiz Deadline',
      body: 'Please review Week 1 Lesson Notes before attempting Quiz 1. Show all working neatly in your workbook ahead of Monday’s Google Meet review session.',
      createdAt: '2026-12-28T08:00:00.000Z',
    },
    {
      id: 'ann-2',
      classLevelId: 'SSS1',
      subjectId: 'SSS1-PHY',
      authorName: 'Ustaz Ibrahim Danjuma',
      authorRole: 'teacher',
      title: 'Graph Paper Requirement for Kinematics Session',
      body: 'All SSS1 Physics students should have graph sheets and a ruler ready for Tuesday’s velocity-time graph practical.',
      createdAt: '2026-12-29T08:00:00.000Z',
    },
  ];

  const forumPosts: ForumPost[] = [
    {
      id: 'fp-1',
      classLevelId: 'JSS2',
      subjectId: 'JSS2-MTH',
      authorUserId: 'usr-teacher-math',
      authorName: 'Ustaz Ibrahim Danjuma',
      authorRole: 'teacher',
      message: 'Welcome to the JSS2 Mathematics discussion space. Post any question on indices or linear equations here before our live session.',
      createdAt: '2026-12-26T09:00:00.000Z',
    },
  ];

  return {
    version: 1,
    users,
    sessions: [],
    invitations: [],
    classLevels: CLASS_LEVELS,
    subjects,
    resources,
    applications,
    students,
    payments,
    liveLessons,
    assessments,
    submissions: [],
    results,
    documents,
    announcements,
    forumPosts,
    supportTickets: [],
    emailLogs: [
      {
        id: 'mail-init-1',
        recipientEmail: 'guardian.lawal@example.com',
        subject: 'SNCL ACADEMY — First Term Tuition Verified & Learning Portal Unlocked',
        bodyPreview: 'Dear Engr. Abdulkadir Lawal, tuition payment SNCL-RCP-2026-0004 (₦125,000) has been verified. Learning access is now active for SNCL-2026-JSS2-0001.',
        eventType: 'tuition_verified',
        deliveryStatus: 'queued_local_log',
        createdAt: '2026-09-05T11:30:00.000Z',
      },
    ],
    auditLogs: [
      {
        id: 'aud-init-1',
        actorEmail: 'system@snclacademy.edu.ng',
        actorRole: 'system',
        action: 'PLATFORM_INITIALIZED',
        targetType: 'system',
        targetId: 'sncl-academy',
        details: 'Initialized 15 NERDC class levels (KG1–SSS3), designated initial Super Admin identities, and development preview records.',
        createdAt: now,
      },
    ],
    uploads: [],
    contactMessages: [],
    vacancies: createSeedVacancies(),
    vacancyApplications: [],
    cms: INITIAL_CMS_CONTENT,
  };
}

class SchoolDatabaseStore {
  private state: DatabaseState;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        this.state = parsed as DatabaseState;
        let dirty = false;
        if (!Array.isArray(this.state.vacancies)) {
          this.state.vacancies = createSeedVacancies();
          dirty = true;
        }
        if (!Array.isArray(this.state.vacancyApplications)) {
          this.state.vacancyApplications = [];
          dirty = true;
        }
        // Refresh default CMS branding only if still using the older Nigeria-only headline
        if (this.state.cms?.heroTitle === 'Structured Nigerian Curriculum Schooling, Built for Global Families.') {
          this.state.cms = { ...INITIAL_CMS_CONTENT, ...this.state.cms,
            tagline: INITIAL_CMS_CONTENT.tagline,
            heroTitle: INITIAL_CMS_CONTENT.heroTitle,
            heroSubtitle: INITIAL_CMS_CONTENT.heroSubtitle,
            heroNotice: INITIAL_CMS_CONTENT.heroNotice,
            aboutHeading: INITIAL_CMS_CONTENT.aboutHeading,
            aboutBody: INITIAL_CMS_CONTENT.aboutBody,
            missionStatement: INITIAL_CMS_CONTENT.missionStatement,
            visionStatement: INITIAL_CMS_CONTENT.visionStatement,
            newsItems: INITIAL_CMS_CONTENT.newsItems,
            events: INITIAL_CMS_CONTENT.events,
            faqs: INITIAL_CMS_CONTENT.faqs,
            documentTemplates: INITIAL_CMS_CONTENT.documentTemplates,
          };
          dirty = true;
        }
        if (dirty) this.persist();
      } catch {
        this.state = createInitialDatabase();
        this.persist();
      }
    } else {
      this.state = createInitialDatabase();
      this.persist();
    }
    this.ensureStaffAndStudentIdDefaults();
  }

  private ensureStaffAndStudentIdDefaults(): void {
    let dirty = false;
    const now = new Date().toISOString();
    for (const saEmail of DESIGNATED_SUPER_ADMIN_EMAILS) {
      const exists = this.state.users.some((u) => normalizeEmail(u.email) === saEmail);
      if (!exists) {
        this.state.users.unshift({
          id: generateId('usr-sa'),
          email: saEmail,
          fullName:
            saEmail === 'snclglobalacademy@gmail.com'
              ? 'SNCL Global Academy Office (Primary Super Admin)'
              : 'Aliyu Ahmed (Primary Super Admin)',
          role: 'primary_super_admin',
          passwordHash: null,
          emailVerified: true,
          mfaEnabled: true,
          status: 'active',
          assignedClassIds: CLASS_LEVELS.map((c) => c.id),
          assignedSubjectIds: [],
          permissions: ['*'],
          createdAt: now,
        });
        dirty = true;
      }
    }
    for (const u of this.state.users) {
      if (u.role !== 'student' && u.role !== 'applicant') {
        if (!u.staffIdCode) {
          u.staffIdCode = generateStaffIdCode(this.state.users);
          dirty = true;
        }
        if (!u.staffPosition || !u.department) {
          const defs = defaultStaffPositionForRole(u.role);
          if (!u.staffPosition) u.staffPosition = defs.position;
          if (!u.department) u.department = defs.department;
          dirty = true;
        }
      }
    }
    for (const s of this.state.students) {
      if (s.registrationFeeVerified === undefined && (s.admissionStatus === 'approved' || s.admissionStatus === 'enrolled')) {
        const linkedApp = s.applicationId ? this.state.applications.find((a) => a.id === s.applicationId) : undefined;
        if (!linkedApp) {
          s.registrationFeeVerified = true;
        } else {
          s.registrationFeeVerified = this.state.payments.some(
            (p) => p.applicationId === linkedApp.id && p.paymentType === 'registration_fee' && p.status === 'verified'
          );
        }
        dirty = true;
      }
    }
    if (dirty) this.persist();
  }

  getState(): DatabaseState {
    return this.state;
  }

  persist(): void {
    const tmpPath = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_FILE);
  }

  logAudit(actor: { email: string; role: string }, action: string, targetType: string, targetId: string, details: string): void {
    this.state.auditLogs.unshift({
      id: generateId('aud'),
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs.length = 500;
    }
    this.persist();
  }

  queueEmail(recipientEmail: string, subject: string, bodyPreview: string, eventType: string): EmailNotificationLog {
    const providerConfigured = Boolean(process.env.EMAIL_PROVIDER_API_KEY && process.env.EMAIL_FROM_ADDRESS);
    const entry: EmailNotificationLog = {
      id: generateId('mail'),
      recipientEmail,
      subject,
      bodyPreview,
      eventType,
      deliveryStatus: providerConfigured ? 'provider_configured_sent' : 'queued_local_log',
      createdAt: new Date().toISOString(),
    };
    this.state.emailLogs.unshift(entry);
    if (this.state.emailLogs.length > 300) {
      this.state.emailLogs.length = 300;
    }
    this.persist();
    return entry;
  }
}

export const db = new SchoolDatabaseStore();
