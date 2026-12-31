-- SNCL ACADEMY — Initial Relational Database Schema (Cloudflare D1 / SQLite compatible)
-- Independent platform schema for Nigerian National Curriculum Virtual School (KG1–SSS3)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN (
    'primary_super_admin',
    'super_admin',
    'school_admin',
    'admissions_officer',
    'finance_officer',
    'academic_admin',
    'teacher',
    'student',
    'staff'
  )),
  password_hash TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending_activation', 'active', 'suspended', 'archived')),
  assigned_class_ids TEXT NOT NULL DEFAULT '[]',
  assigned_subject_ids TEXT NOT NULL DEFAULT '[]',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_invitations (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by_user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS academic_sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  current_term TEXT NOT NULL CHECK (current_term IN ('First Term', 'Second Term', 'Third Term')),
  is_active INTEGER NOT NULL DEFAULT 0,
  promotion_pass_mark INTEGER NOT NULL DEFAULT 50,
  grading_scale_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS class_levels (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  section TEXT NOT NULL CHECK (section IN ('Kindergarten', 'Primary', 'Junior Secondary', 'Senior Secondary')),
  display_order INTEGER NOT NULL,
  term_tuition_ngn INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  class_level_id TEXT NOT NULL REFERENCES class_levels(id),
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  nerdc_source TEXT NOT NULL,
  curriculum_version TEXT NOT NULL,
  overview TEXT NOT NULL,
  learning_objectives_json TEXT NOT NULL DEFAULT '[]',
  scheme_of_work_json TEXT NOT NULL DEFAULT '[]',
  assessment_criteria TEXT NOT NULL,
  recommended_reading_json TEXT NOT NULL DEFAULT '[]',
  teacher_user_id TEXT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  applicant_full_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  gender TEXT NOT NULL,
  nationality TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  residential_address TEXT NOT NULL,
  guardian_name TEXT NOT NULL,
  guardian_relationship TEXT NOT NULL,
  guardian_email TEXT NOT NULL,
  guardian_phone TEXT NOT NULL,
  emergency_contact_name TEXT NOT NULL,
  emergency_contact_phone TEXT NOT NULL,
  previous_school TEXT,
  intended_class_id TEXT NOT NULL REFERENCES class_levels(id),
  educational_history TEXT,
  consent_accepted INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN (
    'draft',
    'submitted',
    'awaiting_registration_payment',
    'payment_under_review',
    'payment_rejected',
    'under_admissions_review',
    'additional_info_required',
    'approved',
    'rejected',
    'withdrawn'
  )),
  documents_json TEXT NOT NULL DEFAULT '[]',
  internal_notes_json TEXT NOT NULL DEFAULT '[]',
  student_id_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  student_id_code TEXT NOT NULL UNIQUE,
  application_id TEXT REFERENCES applications(id),
  class_level_id TEXT NOT NULL REFERENCES class_levels(id),
  academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id),
  guardian_name TEXT NOT NULL,
  guardian_email TEXT NOT NULL,
  guardian_phone TEXT NOT NULL,
  admission_status TEXT NOT NULL DEFAULT 'approved',
  tuition_fee_ngn INTEGER NOT NULL,
  discount_ngn INTEGER NOT NULL DEFAULT 0,
  paid_ngn INTEGER NOT NULL DEFAULT 0,
  tuition_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (tuition_status IN ('unpaid', 'payment_under_review', 'partial', 'verified', 'scholarship_approved')),
  learning_access_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('registration_fee', 'tuition_fee', 'other_charge')),
  reference_code TEXT NOT NULL,
  payer_name TEXT NOT NULL,
  payer_email TEXT NOT NULL,
  application_id TEXT REFERENCES applications(id),
  student_id TEXT REFERENCES students(id),
  amount_ngn INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  payment_method TEXT NOT NULL,
  evidence_upload_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'under_review', 'verified', 'rejected', 'reversed')),
  reviewed_by_user_id TEXT REFERENCES users(id),
  review_notes TEXT,
  receipt_number TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS curriculum_resources (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  class_level_id TEXT NOT NULL REFERENCES class_levels(id),
  term TEXT NOT NULL,
  week_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('lesson_note', 'pdf', 'video', 'practice_exercise', 'revision_guide', 'teacher_resource')),
  content_markdown TEXT NOT NULL,
  source_attribution TEXT NOT NULL,
  version_label TEXT NOT NULL,
  upload_id TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS live_lessons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  class_level_id TEXT NOT NULL REFERENCES class_levels(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  teacher_user_id TEXT NOT NULL REFERENCES users(id),
  scheduled_start TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  meeting_link TEXT NOT NULL,
  meeting_provider TEXT NOT NULL DEFAULT 'google_meet',
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'rescheduled', 'cancelled')),
  attendance_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  class_level_id TEXT NOT NULL REFERENCES class_levels(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  teacher_user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('assignment', 'quiz', 'continuous_assessment', 'examination')),
  instructions TEXT NOT NULL,
  due_date TEXT NOT NULL,
  max_score INTEGER NOT NULL,
  weight_percent INTEGER NOT NULL,
  questions_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  response_text TEXT,
  answers_json TEXT NOT NULL DEFAULT '[]',
  upload_id TEXT,
  score REAL,
  feedback TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'auto_graded', 'graded', 'released')),
  graded_by_user_id TEXT REFERENCES users(id),
  submitted_at TEXT NOT NULL,
  graded_at TEXT
);

CREATE TABLE IF NOT EXISTS academic_results (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  academic_session_id TEXT NOT NULL REFERENCES academic_sessions(id),
  term TEXT NOT NULL,
  ca_score REAL NOT NULL DEFAULT 0,
  exam_score REAL NOT NULL DEFAULT 0,
  total_score REAL NOT NULL DEFAULT 0,
  grade TEXT NOT NULL,
  teacher_comment TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'released')),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS official_documents (
  id TEXT PRIMARY KEY,
  document_number TEXT NOT NULL UNIQUE,
  verification_code TEXT NOT NULL UNIQUE,
  document_type TEXT NOT NULL CHECK (document_type IN ('admission_letter', 'student_id_card', 'fee_receipt', 'payment_statement', 'term_report_card', 'annual_report_card', 'transcript', 'completion_certificate')),
  student_id TEXT NOT NULL REFERENCES students(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'revoked')),
  approved_by_user_id TEXT REFERENCES users(id),
  payload_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  issued_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_applications_ref ON applications(reference_number);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_level_id);
CREATE INDEX IF NOT EXISTS idx_payments_type_status ON payments(payment_type, status);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
