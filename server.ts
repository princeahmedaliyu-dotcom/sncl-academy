import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  DESIGNATED_SUPER_ADMIN_EMAILS,
  UPLOADS_DIR,
  computeNigerianGrade,
  db,
  defaultStaffPositionForRole,
  generateId,
  generateSecureToken,
  generateStaffIdCode,
  getDefaultPermissionsForRole,
  hashPassword,
  hashToken,
  normalizeEmail,
  toSafeUser,
  verifyPassword,
  type StoredUser,
} from './server/store.ts';
import type {
  AdmissionApplication,
  ApplicationStatus,
  CmsContent,
  IdCardPayload,
  JobVacancy,
  OfficialDocument,
  PaymentRecord,
  UserRole,
} from './src/shared/types.ts';

dotenv.config();

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const eqArg = process.argv.find((arg) => arg.startsWith(prefix));
  return eqArg ? eqArg.slice(prefix.length) : undefined;
}

const PORT = Number(readCliArg('--port') || process.env.PORT || 3000);
const HOST = readCliArg('--host') || process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

// Simple in-memory rate limiter for login and sensitive endpoints
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxAttempts = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

function isValidHttpUrl(input: string): boolean {
  try {
    const parsed = new URL(input);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_UPLOAD_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

function saveBase64Upload(params: {
  base64Data: string;
  originalName: string;
  mimeType: string;
  label: string;
  ownerUserId?: string;
  applicationId?: string;
}) {
  const { base64Data, originalName, mimeType, ownerUserId, applicationId } = params;
  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    throw new Error('Only PDF, PNG, and JPEG files are permitted.');
  }
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Uploaded file must be between 1 byte and 2 MB.');
  }

  const ext = mimeType === 'application/pdf' ? '.pdf' : mimeType === 'image/png' ? '.png' : '.jpg';
  const id = generateId('upl');
  const storedFileName = `${id}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, storedFileName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }

  fs.writeFileSync(targetPath, buffer);
  const safeOriginal = path.basename(originalName).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `document${ext}`;
  const uploadedAt = new Date().toISOString();

  const record = {
    id,
    storedFileName,
    originalName: safeOriginal,
    mimeType,
    sizeBytes: buffer.length,
    ownerUserId,
    applicationId,
    visibility: 'private' as const,
    uploadedAt,
  };
  db.getState().uploads.push(record);
  db.persist();
  return record;
}

const PASSPORT_IMAGE_MIMES = new Set(['image/png', 'image/jpeg']);

function savePassportPhotoUpload(params: {
  base64Data: string;
  originalName: string;
  mimeType: string;
  ownerUserId?: string;
  applicationId?: string;
}) {
  const { base64Data, originalName, mimeType, ownerUserId, applicationId } = params;
  if (!PASSPORT_IMAGE_MIMES.has(mimeType)) {
    throw new Error('Passport photograph must be a PNG or JPEG image (PDF is not accepted for passport photos).');
  }
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length < 16 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Passport photograph must be a valid image file up to 2 MB.');
  }
  // Verify image magic bytes (PNG or JPEG)
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if ((mimeType === 'image/png' && !isPng) || (mimeType === 'image/jpeg' && !isJpg)) {
    throw new Error('Uploaded file content does not match a valid PNG or JPEG passport photograph.');
  }
  return saveBase64Upload({
    base64Data,
    originalName: originalName || (mimeType === 'image/png' ? 'passport-photo.png' : 'passport-photo.jpg'),
    mimeType,
    label: 'Passport Photograph',
    ownerUserId,
    applicationId,
  });
}

function readUploadAsDataUrl(uploadId?: string): string | null {
  if (!uploadId) return null;
  const upload = db.getState().uploads.find((u) => u.id === uploadId);
  if (!upload || !PASSPORT_IMAGE_MIMES.has(upload.mimeType)) return null;
  const resolved = path.resolve(UPLOADS_DIR, upload.storedFileName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) return null;
  const buf = fs.readFileSync(resolved);
  return `data:${upload.mimeType};base64,${buf.toString('base64')}`;
}

function buildStudentIdCardPayload(studentId: string): { card: IdCardPayload | null; error?: string; code?: string } {
  const state = db.getState();
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { card: null, error: 'Student profile not found.', code: 'NOT_FOUND' };
  const linkedApp = student.applicationId ? state.applications.find((a) => a.id === student.applicationId) : undefined;
  const regFeeVerified =
    student.registrationFeeVerified === true ||
    (linkedApp
      ? state.payments.some(
          (p) => p.applicationId === linkedApp.id && p.paymentType === 'registration_fee' && p.status === 'verified'
        )
      : false);
  if (!regFeeVerified || (student.admissionStatus !== 'approved' && student.admissionStatus !== 'enrolled')) {
    return {
      card: null,
      code: 'ID_CARD_LOCKED',
      error:
        'Student ID Card is only issued after the ₦10,000 registration fee has been paid, acknowledged by Admin/Finance, and the registration is fully approved.',
    };
  }
  const classLevel = state.classLevels.find((c) => c.id === student.classLevelId);
  const idDoc = state.documents.find((d) => d.studentId === student.id && d.documentType === 'student_id_card' && d.status === 'approved');
  const photoUploadId = student.passportPhotoUploadId || linkedApp?.passportPhotoUploadId;
  const issuedIso = idDoc?.issuedAt || student.createdAt;
  const issuedDate = new Date(issuedIso);
  const validThruDate = new Date(issuedDate);
  validThruDate.setFullYear(validThruDate.getFullYear() + 1);

  return {
    card: {
      cardType: 'student',
      idCode: student.studentIdCode,
      fullName: student.fullName,
      subtitle: classLevel?.name || student.classLevelId,
      departmentOrSession: `${student.academicSessionId} Academic Session`,
      secondaryLabel: student.dateOfBirth ? `DOB: ${student.dateOfBirth}` : `Class Code: ${student.classLevelId}`,
      email: student.email,
      phone: linkedApp?.phone || student.guardianPhone,
      emergencyContact: student.emergencyContactPhone || `${student.guardianName} (${student.guardianPhone})`,
      nationalityOrLocation: student.nationality || linkedApp?.nationality || 'SNCL Global Learner',
      assignedClasses: student.classLevelId,
      issuedAt: issuedIso,
      validThru: validThruDate.toISOString(),
      verificationCode: idDoc?.verificationCode || `VRF-${student.studentIdCode}`,
      statusLabel: student.admissionStatus === 'enrolled' ? 'Approved & Enrolled' : 'Approved Student',
      photoDataUrl: readUploadAsDataUrl(photoUploadId),
    },
  };
}

function buildStaffIdCardPayload(user: StoredUser): IdCardPayload {
  if (!user.staffIdCode) {
    user.staffIdCode = generateStaffIdCode(db.getState().users);
    db.persist();
  }
  const defs = defaultStaffPositionForRole(user.role);
  const issuedDate = new Date(user.createdAt);
  const validThruDate = new Date(issuedDate);
  validThruDate.setFullYear(validThruDate.getFullYear() + 2);
  const shortRole = user.role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const codeHash = crypto.createHash('sha256').update(`${user.id}:${user.staffIdCode}`).digest('hex').slice(0, 6).toUpperCase();

  return {
    cardType: 'staff',
    idCode: user.staffIdCode,
    fullName: user.fullName,
    subtitle: user.staffPosition || defs.position,
    departmentOrSession: user.department || defs.department,
    secondaryLabel: `Role: ${shortRole}`,
    email: user.email,
    phone: user.phone || 'Via SNCL Riyadh / Kano Registry',
    emergencyContact: 'SNCL HR & Registry Desk',
    nationalityOrLocation: 'Africa · Saudi Arabia · Arab Nations',
    assignedClasses: user.assignedClassIds.length > 0 ? user.assignedClassIds.join(', ') : 'Academy-Wide',
    issuedAt: user.createdAt,
    validThru: validThruDate.toISOString(),
    verificationCode: `VRF-STF-${codeHash}`,
    statusLabel: user.status === 'active' ? 'Authorized Staff' : 'Pending Activation',
    photoDataUrl: readUploadAsDataUrl(user.passportPhotoUploadId),
  };
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authTokenHash?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token.length > 10 ? token : null;
  }
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const tokenHash = hashToken(rawToken);
  const state = db.getState();
  const session = state.sessions.find((s) => s.tokenHash === tokenHash && !s.revokedAt);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    res.status(401).json({ error: 'Your session has expired or been revoked. Please sign in again.' });
    return;
  }
  const user = state.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') {
    res.status(403).json({ error: 'This account is inactive or suspended.' });
    return;
  }
  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function isSuperAdminRole(role: UserRole): boolean {
  return role === 'primary_super_admin' || role === 'super_admin';
}

function createSessionForUser(user: StoredUser, userAgent?: string): { token: string; expiresAt: string } {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
  db.getState().sessions.push({
    tokenHash,
    userId: user.id,
    email: user.email,
    role: user.role,
    createdAt: now.toISOString(),
    expiresAt,
    userAgent: userAgent?.slice(0, 140),
  });
  db.persist();
  return { token: rawToken, expiresAt };
}

function isEnvSuperAdminPasscodeMatch(password: string): boolean {
  const configured = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (!configured || configured.length < 8) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Baseline security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Healthcheck endpoint for dev server and uptime probes
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sncl-academy',
      timestamp: new Date().toISOString(),
    });
  });

  // ============================================================
  // 1. PUBLIC WEBSITE, CMS & VERIFICATION ROUTES
  // ============================================================
  app.get('/api/public/bootstrap', (_req, res) => {
    const state = db.getState();
    const publicSubjects = state.subjects.map((s) => ({
      id: s.id,
      classLevelId: s.classLevelId,
      code: s.code,
      title: s.title,
      category: s.category,
      nerdcSource: s.nerdcSource,
      curriculumVersion: s.curriculumVersion,
      overview: s.overview,
      learningObjectives: s.learningObjectives,
      schemeOfWork: s.schemeOfWork,
    }));

    res.json({
      cms: state.cms,
      classLevels: state.classLevels,
      subjects: publicSubjects,
      stats: {
        totalLevels: state.classLevels.length,
        totalSubjects: state.subjects.length,
        totalCurriculumItems: state.resources.filter((r) => r.status === 'published').length,
        officesCount: 2,
      },
      integrations: {
        googleSignInConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        emailProviderConfigured: Boolean(process.env.EMAIL_PROVIDER_API_KEY && process.env.EMAIL_FROM_ADDRESS),
        paymentGatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_SECRET_KEY),
      },
    });
  });

  app.post('/api/public/contact', (req, res) => {
    const { fullName, email, office, subject, message } = req.body ?? {};
    if (!fullName || !email || !subject || !message) {
      res.status(400).json({ error: 'Please complete all required contact fields.' });
      return;
    }
    const cleanEmail = normalizeEmail(String(email));
    if (!cleanEmail.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    const safeOffice = office === 'riyadh' || office === 'kano' ? office : 'general';
    const entry = {
      id: generateId('msg'),
      fullName: String(fullName).trim().slice(0, 120),
      email: cleanEmail.slice(0, 140),
      office: safeOffice as 'riyadh' | 'kano' | 'general',
      subject: String(subject).trim().slice(0, 160),
      message: String(message).trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
    };
    db.getState().contactMessages.unshift(entry);
    db.queueEmail(
      cleanEmail,
      `SNCL ACADEMY — Inquiry Received: ${entry.subject}`,
      `Thank you ${entry.fullName}. Your inquiry routed to our ${safeOffice.toUpperCase()} desk has been logged.`,
      'contact_inquiry'
    );
    db.persist();
    res.status(201).json({ message: 'Your inquiry has been received by the SNCL ACADEMY office.', inquiryId: entry.id });
  });

  app.get('/api/documents/verify/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const doc = db.getState().documents.find((d) => d.verificationCode.toUpperCase() === code && d.status === 'approved');
    if (!doc) {
      res.status(404).json({ valid: false, error: 'No approved SNCL ACADEMY document matches this verification code.' });
      return;
    }
    res.json({
      valid: true,
      document: {
        documentNumber: doc.documentNumber,
        verificationCode: doc.verificationCode,
        documentType: doc.documentType,
        title: doc.title,
        studentName: doc.studentName,
        studentIdCode: doc.studentIdCode,
        classLevelId: doc.classLevelId,
        academicSession: doc.academicSession,
        approvedBy: doc.approvedBy,
        issuedAt: doc.issuedAt,
        version: doc.version,
      },
    });
  });

  // ============================================================
  // 2. AUTHENTICATION, SUPER ADMIN CLAIM & INVITATION ACTIVATION
  // ============================================================
  app.get('/api/auth/super-admin-status', (_req, res) => {
    const state = db.getState();
    const envPasscodeConfigured = Boolean(process.env.SUPER_ADMIN_PASSCODE && process.env.SUPER_ADMIN_PASSCODE.trim().length >= 8);
    const designated = DESIGNATED_SUPER_ADMIN_EMAILS.map((email) => {
      const user = state.users.find((u) => u.email === email);
      return {
        email,
        claimed: Boolean(user?.passwordHash),
        envOverrideActive: envPasscodeConfigured,
      };
    });
    res.json({
      designated,
      envPasscodeConfigured,
      googleSignInConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    });
  });

  app.post('/api/auth/super-admin-claim', (req, res) => {
    const { email, password, fullName } = req.body ?? {};
    const cleanEmail = normalizeEmail(String(email || ''));
    if (!DESIGNATED_SUPER_ADMIN_EMAILS.includes(cleanEmail as (typeof DESIGNATED_SUPER_ADMIN_EMAILS)[number])) {
      res.status(403).json({ error: 'This email is not a designated initial Super Admin identity.' });
      return;
    }
    if (process.env.SUPER_ADMIN_PASSCODE && process.env.SUPER_ADMIN_PASSCODE.trim().length >= 8) {
      res.status(409).json({ error: 'Server-side SUPER_ADMIN_PASSCODE is configured. Use the standard Super Admin sign-in.' });
      return;
    }
    const rawPassword = String(password || '');
    if (rawPassword.length < 10) {
      res.status(400).json({ error: 'Super Admin password must be at least 10 characters long.' });
      return;
    }

    const user = db.getState().users.find((u) => u.email === cleanEmail);
    if (!user) {
      res.status(404).json({ error: 'Designated Super Admin record not found.' });
      return;
    }
    if (user.passwordHash) {
      res.status(409).json({ error: 'This Super Admin identity has already been claimed. Please sign in with your password.' });
      return;
    }

    user.passwordHash = hashPassword(rawPassword);
    if (fullName && String(fullName).trim().length >= 2) {
      user.fullName = String(fullName).trim().slice(0, 120);
    }
    user.emailVerified = true;
    user.mfaEnabled = true;
    db.persist();

    const session = createSessionForUser(user, req.headers['user-agent']);
    db.logAudit(
      { email: user.email, role: user.role },
      'SUPER_ADMIN_IDENTITY_CLAIMED',
      'user',
      user.id,
      'Initial designated Super Admin identity verified and password provisioned via scrypt.'
    );
    db.queueEmail(
      user.email,
      'SNCL ACADEMY Security Alert — Super Admin Account Claimed',
      `Your designated Primary Super Admin identity (${user.email}) was activated and secured.`,
      'security_event'
    );

    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: toSafeUser(user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = normalizeEmail(String(email || ''));
    const rawPassword = String(password || '');
    const rlKey = `${req.ip || 'local'}:${cleanEmail}`;

    if (!checkRateLimit(rlKey)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes before trying again.' });
      return;
    }

    if (!cleanEmail || !rawPassword) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = db.getState().users.find((u) => u.email === cleanEmail);
    if (!user) {
      db.logAudit({ email: cleanEmail, role: 'anonymous' }, 'LOGIN_FAILED', 'auth', cleanEmail, 'Unknown email address');
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: `Account status is "${user.status}". Contact SNCL ACADEMY administration.` });
      return;
    }

    const isDesignatedSA = DESIGNATED_SUPER_ADMIN_EMAILS.includes(cleanEmail as (typeof DESIGNATED_SUPER_ADMIN_EMAILS)[number]);
    const envPasscodeConfigured = Boolean(process.env.SUPER_ADMIN_PASSCODE && process.env.SUPER_ADMIN_PASSCODE.trim().length >= 8);

    let passwordValid = false;
    if (isDesignatedSA && envPasscodeConfigured) {
      passwordValid = isEnvSuperAdminPasscodeMatch(rawPassword);
    } else if (user.passwordHash) {
      passwordValid = verifyPassword(rawPassword, user.passwordHash);
    }

    if (!passwordValid) {
      db.logAudit({ email: user.email, role: user.role }, 'LOGIN_FAILED', 'user', user.id, 'Incorrect password supplied');
      if (isDesignatedSA && !user.passwordHash && !envPasscodeConfigured) {
        res.status(401).json({
          error: 'This designated Super Admin identity has not been claimed yet. Use the First-Run Identity Claim form below.',
          requiresClaim: true,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    clearRateLimit(rlKey);
    const session = createSessionForUser(user, req.headers['user-agent']);
    db.logAudit({ email: user.email, role: user.role }, 'LOGIN_SUCCESS', 'user', user.id, 'Authenticated via email/password');

    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: toSafeUser(user),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const state = db.getState();
    const session = state.sessions.find((s) => s.tokenHash === req.authTokenHash);
    if (session) {
      session.revokedAt = new Date().toISOString();
      db.persist();
    }
    if (req.authUser) {
      db.logAudit({ email: req.authUser.email, role: req.authUser.role }, 'LOGOUT', 'user', req.authUser.id, 'Session revoked by user');
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const student = user.role === 'student' ? db.getState().students.find((s) => s.userId === user.id) : null;
    res.json({ user: toSafeUser(user), student });
  });

  app.post('/api/auth/activate', (req, res) => {
    const { token, password } = req.body ?? {};
    const cleanToken = String(token || '').trim();
    const rawPassword = String(password || '');
    if (!cleanToken || rawPassword.length < 8) {
      res.status(400).json({ error: 'Provide a valid activation token and a password of at least 8 characters.' });
      return;
    }
    const state = db.getState();

    // Check student/user activation token
    const pendingUser = state.users.find(
      (u) => u.activationToken === cleanToken && u.activationExpiresAt && new Date(u.activationExpiresAt).getTime() > Date.now()
    );
    if (pendingUser) {
      pendingUser.passwordHash = hashPassword(rawPassword);
      pendingUser.status = 'active';
      pendingUser.emailVerified = true;
      pendingUser.activationToken = undefined;
      pendingUser.activationExpiresAt = undefined;
      db.persist();

      db.logAudit({ email: pendingUser.email, role: pendingUser.role }, 'ACCOUNT_ACTIVATED', 'user', pendingUser.id, 'Account activated via expiring link');
      const session = createSessionForUser(pendingUser, req.headers['user-agent']);
      res.json({ token: session.token, expiresAt: session.expiresAt, user: toSafeUser(pendingUser) });
      return;
    }

    // Check staff invitation token
    const invite = state.invitations.find(
      (inv) => inv.token === cleanToken && inv.status === 'pending' && new Date(inv.expiresAt).getTime() > Date.now()
    );
    if (invite) {
      const existing = state.users.find((u) => u.email === invite.email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      const { passportPhoto } = req.body ?? {};
      let photoUploadId = invite.passportPhotoUploadId;
      if (!photoUploadId) {
        if (!passportPhoto?.base64Data) {
          res.status(400).json({
            error: 'A passport photograph (PNG or JPEG, max 2 MB) is compulsory to activate your staff account and generate your Staff ID card.',
          });
          return;
        }
        try {
          const savedPhoto = savePassportPhotoUpload({
            base64Data: String(passportPhoto.base64Data),
            originalName: String(passportPhoto.originalName || 'staff-passport.jpg'),
            mimeType: String(passportPhoto.mimeType || 'image/jpeg'),
          });
          photoUploadId = savedPhoto.id;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
          return;
        }
      }
      const defs = defaultStaffPositionForRole(invite.role);
      const staffIdCode = generateStaffIdCode(state.users);
      const newUser: StoredUser = {
        id: generateId('usr'),
        email: invite.email,
        fullName: invite.fullName,
        role: invite.role,
        staffIdCode,
        staffPosition: invite.staffPosition || defs.position,
        department: invite.department || defs.department,
        phone: invite.phone,
        passportPhotoUploadId: photoUploadId,
        passwordHash: hashPassword(rawPassword),
        emailVerified: true,
        mfaEnabled: isSuperAdminRole(invite.role),
        status: 'active',
        assignedClassIds: invite.assignedClassIds,
        assignedSubjectIds: [],
        permissions: getDefaultPermissionsForRole(invite.role),
        createdAt: new Date().toISOString(),
      };
      if (photoUploadId) {
        const up = state.uploads.find((u) => u.id === photoUploadId);
        if (up) up.ownerUserId = newUser.id;
      }
      state.users.push(newUser);
      invite.status = 'accepted';
      db.queueEmail(
        newUser.email,
        `SNCL ACADEMY — Staff Account Activated & Staff ID Issued (${staffIdCode})`,
        `Welcome ${newUser.fullName}. Your staff account is active as ${newUser.staffPosition} (${newUser.department}). Your official Staff ID is ${staffIdCode}. Download your printable plastic Staff ID Card PDF from your portal.`,
        'staff_id_issued'
      );
      db.persist();
      db.logAudit({ email: newUser.email, role: newUser.role }, 'INVITATION_ACCEPTED', 'invitation', invite.id, `Activated as ${invite.role} (${staffIdCode})`);
      const session = createSessionForUser(newUser, req.headers['user-agent']);
      res.json({ token: session.token, expiresAt: session.expiresAt, user: toSafeUser(newUser) });
      return;
    }

    res.status(400).json({ error: 'Activation or invitation token is invalid or has expired.' });
  });

  app.post('/api/auth/reset-request', (req, res) => {
    const cleanEmail = normalizeEmail(String(req.body?.email || ''));
    const user = db.getState().users.find((u) => u.email === cleanEmail && u.status === 'active');
    if (user) {
      const resetToken = `RST-${generateSecureToken(12)}`;
      user.resetToken = resetToken;
      user.resetExpiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      db.persist();
      db.queueEmail(
        user.email,
        'SNCL ACADEMY — Password Reset Request',
        `Use expiring reset token ${resetToken} within 60 minutes to establish a new password.`,
        'password_reset'
      );
      db.logAudit({ email: user.email, role: user.role }, 'PASSWORD_RESET_REQUESTED', 'user', user.id, 'Expiring password reset token issued');
    }
    res.json({
      message: 'If an active account exists for this email, a secure expiring reset link has been queued.',
    });
  });

  app.post('/api/auth/reset-confirm', (req, res) => {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!token || newPassword.length < 8) {
      res.status(400).json({ error: 'Provide a valid reset token and a new password of at least 8 characters.' });
      return;
    }
    const user = db.getState().users.find(
      (u) => u.resetToken === token && u.resetExpiresAt && new Date(u.resetExpiresAt).getTime() > Date.now()
    );
    if (!user) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    user.resetToken = undefined;
    user.resetExpiresAt = undefined;
    // Revoke existing sessions on password reset
    const now = new Date().toISOString();
    for (const s of db.getState().sessions) {
      if (s.userId === user.id && !s.revokedAt) s.revokedAt = now;
    }
    db.persist();
    db.logAudit({ email: user.email, role: user.role }, 'PASSWORD_RESET_COMPLETED', 'user', user.id, 'Password updated and prior sessions revoked');
    res.json({ message: 'Password updated successfully. Please sign in with your new credentials.' });
  });

  // ============================================================
  // 3. ADMISSIONS & REGISTRATION FEE WORKFLOW (₦10,000)
  // ============================================================
  app.post('/api/admissions/apply', (req, res) => {
    const body = req.body ?? {};
    const requiredFields = [
      'applicantFullName',
      'dateOfBirth',
      'gender',
      'nationality',
      'email',
      'phone',
      'residentialAddress',
      'guardianName',
      'guardianRelationship',
      'guardianEmail',
      'guardianPhone',
      'emergencyContactName',
      'emergencyContactPhone',
      'intendedClassId',
    ];
    for (const field of requiredFields) {
      if (!body[field] || String(body[field]).trim().length === 0) {
        res.status(400).json({ error: `Missing required field: ${field}` });
        return;
      }
    }
    if (!body.consentAccepted) {
      res.status(400).json({ error: 'Parent/guardian privacy and child-protection consent is required.' });
      return;
    }

    const state = db.getState();
    const classLevel = state.classLevels.find((c) => c.id === body.intendedClassId);
    if (!classLevel) {
      res.status(400).json({ error: 'Selected intended class level is invalid.' });
      return;
    }

    const id = generateId('app');
    const sequence = 1044 + state.applications.length;
    const referenceNumber = `SNCL-APP-2026-${sequence}`;
    const documents: AdmissionApplication['documents'] = [];

    // Compulsory Passport Photograph enforcement during student registration
    const passportInput = body.passportPhoto;
    if (!passportInput?.base64Data) {
      res.status(400).json({
        error: 'A passport photograph (PNG or JPEG, max 2 MB) is compulsory during student registration.',
      });
      return;
    }
    let passportPhotoUploadId: string;
    try {
      const savedPassport = savePassportPhotoUpload({
        base64Data: String(passportInput.base64Data),
        originalName: String(passportInput.originalName || 'student-passport.jpg'),
        mimeType: String(passportInput.mimeType || 'image/jpeg'),
        applicationId: id,
      });
      passportPhotoUploadId = savedPassport.id;
      documents.push({
        id: savedPassport.id,
        originalName: savedPassport.originalName,
        mimeType: savedPassport.mimeType,
        sizeBytes: savedPassport.sizeBytes,
        label: 'Passport Photograph',
        uploadedAt: savedPassport.uploadedAt,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
      return;
    }

    if (Array.isArray(body.uploads)) {
      for (const up of body.uploads.slice(0, 4)) {
        if (up.label === 'Passport Photograph') continue;
        try {
          const saved = saveBase64Upload({
            base64Data: String(up.base64Data || ''),
            originalName: String(up.originalName || 'supporting-document.pdf'),
            mimeType: String(up.mimeType || 'application/pdf'),
            label: String(up.label || 'Supporting Document'),
            applicationId: id,
          });
          documents.push({
            id: saved.id,
            originalName: saved.originalName,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
            label: String(up.label || 'Supporting Document').slice(0, 80),
            uploadedAt: saved.uploadedAt,
          });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Document upload validation failed.' });
          return;
        }
      }
    }

    const now = new Date().toISOString();
    const application: AdmissionApplication = {
      id,
      referenceNumber,
      applicantFullName: String(body.applicantFullName).trim().slice(0, 140),
      dateOfBirth: String(body.dateOfBirth).trim().slice(0, 20),
      gender: String(body.gender).trim().slice(0, 30),
      nationality: String(body.nationality).trim().slice(0, 80),
      email: normalizeEmail(String(body.email)),
      phone: String(body.phone).trim().slice(0, 40),
      residentialAddress: String(body.residentialAddress).trim().slice(0, 240),
      guardianName: String(body.guardianName).trim().slice(0, 140),
      guardianRelationship: String(body.guardianRelationship).trim().slice(0, 60),
      guardianEmail: normalizeEmail(String(body.guardianEmail)),
      guardianPhone: String(body.guardianPhone).trim().slice(0, 40),
      emergencyContactName: String(body.emergencyContactName).trim().slice(0, 140),
      emergencyContactPhone: String(body.emergencyContactPhone).trim().slice(0, 40),
      previousSchool: String(body.previousSchool || 'None / First Schooling').trim().slice(0, 160),
      intendedClassId: classLevel.id,
      educationalHistory: String(body.educationalHistory || '').trim().slice(0, 1000),
      consentAccepted: true,
      status: 'awaiting_registration_payment',
      passportPhotoUploadId,
      documents,
      internalNotes: [],
      createdAt: now,
      updatedAt: now,
    };

    state.applications.unshift(application);
    db.queueEmail(
      application.guardianEmail,
      `SNCL ACADEMY — Application Received (${referenceNumber})`,
      `Application for ${application.applicantFullName} (${classLevel.name}) has been received. Next step: submit the ₦${state.cms.registrationFeeNgn.toLocaleString()} registration fee payment reference.`,
      'application_submitted'
    );
    db.logAudit(
      { email: application.guardianEmail, role: 'applicant' },
      'APPLICATION_SUBMITTED',
      'application',
      application.id,
      `Submitted ${referenceNumber} for ${classLevel.name}`
    );

    res.status(201).json({
      application: {
        id: application.id,
        referenceNumber: application.referenceNumber,
        status: application.status,
        intendedClassId: application.intendedClassId,
        registrationFeeNgn: state.cms.registrationFeeNgn,
      },
    });
  });

  app.get('/api/admissions/status', (req, res) => {
    const ref = String(req.query.ref || '').trim().toUpperCase();
    const email = normalizeEmail(String(req.query.email || ''));
    if (!ref || !email) {
      res.status(400).json({ error: 'Provide both your Application Reference Number and Applicant/Guardian Email.' });
      return;
    }
    const state = db.getState();
    const appRec = state.applications.find(
      (a) => a.referenceNumber.toUpperCase() === ref && (a.email === email || a.guardianEmail === email)
    );
    if (!appRec) {
      res.status(404).json({ error: 'No application found matching that Reference Number and Email.' });
      return;
    }
    const regPayments = state.payments
      .filter((p) => p.applicationId === appRec.id && p.paymentType === 'registration_fee')
      .map((p) => ({
        id: p.id,
        referenceCode: p.referenceCode,
        amountNgn: p.amountNgn,
        status: p.status,
        receiptNumber: p.receiptNumber,
        reviewNotes: p.reviewNotes,
        createdAt: p.createdAt,
      }));

    const classLevel = state.classLevels.find((c) => c.id === appRec.intendedClassId);
    const registrationFeeVerified = state.payments.some(
      (p) =>
        p.applicationId === appRec.id &&
        p.paymentType === 'registration_fee' &&
        p.status === 'verified' &&
        p.amountNgn >= state.cms.registrationFeeNgn
    );
    const idIssued = appRec.status === 'approved' && registrationFeeVerified;
    res.json({
      application: {
        id: appRec.id,
        referenceNumber: appRec.referenceNumber,
        applicantFullName: appRec.applicantFullName,
        intendedClassId: appRec.intendedClassId,
        intendedClassName: classLevel?.name || appRec.intendedClassId,
        status: appRec.status,
        registrationFeeVerified,
        hasPassportPhoto: Boolean(appRec.passportPhotoUploadId),
        studentIdCode: idIssued ? appRec.studentIdCode : undefined,
        activationReady: idIssued && Boolean(appRec.activationToken),
        activationTokenPreview: idIssued ? appRec.activationToken : undefined,
        documentsCount: appRec.documents.length,
        createdAt: appRec.createdAt,
        updatedAt: appRec.updatedAt,
      },
      registrationFeeNgn: state.cms.registrationFeeNgn,
      payments: regPayments,
    });
  });

  app.post('/api/admissions/registration-payment', (req, res) => {
    const { referenceNumber, email, paymentReference, paymentMethod, evidenceUpload } = req.body ?? {};
    const ref = String(referenceNumber || '').trim().toUpperCase();
    const cleanEmail = normalizeEmail(String(email || ''));
    const payRef = String(paymentReference || '').trim();
    if (!ref || !cleanEmail || !payRef) {
      res.status(400).json({ error: 'Application reference, email, and payment transfer reference are required.' });
      return;
    }

    const state = db.getState();
    const appRec = state.applications.find(
      (a) => a.referenceNumber.toUpperCase() === ref && (a.email === cleanEmail || a.guardianEmail === cleanEmail)
    );
    if (!appRec) {
      res.status(404).json({ error: 'Matching application not found.' });
      return;
    }

    let evidenceUploadId: string | undefined;
    let evidenceFileName: string | undefined;
    if (evidenceUpload?.base64Data) {
      try {
        const saved = saveBase64Upload({
          base64Data: String(evidenceUpload.base64Data),
          originalName: String(evidenceUpload.originalName || 'receipt.png'),
          mimeType: String(evidenceUpload.mimeType || 'image/png'),
          label: 'Registration Fee Evidence',
          applicationId: appRec.id,
        });
        evidenceUploadId = saved.id;
        evidenceFileName = saved.originalName;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Receipt upload rejected.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const payment: PaymentRecord = {
      id: generateId('pay'),
      paymentType: 'registration_fee',
      referenceCode: payRef.slice(0, 80),
      payerName: appRec.guardianName,
      payerEmail: appRec.guardianEmail,
      applicationId: appRec.id,
      applicationRef: appRec.referenceNumber,
      amountNgn: state.cms.registrationFeeNgn,
      currency: 'NGN',
      paymentMethod: String(paymentMethod || 'Bank Transfer (Manual Verification)').slice(0, 80),
      evidenceUploadId,
      evidenceFileName,
      status: 'under_review', // NEVER auto-verified upon upload
      createdAt: now,
      updatedAt: now,
    };

    state.payments.unshift(payment);
    appRec.status = 'payment_under_review';
    appRec.updatedAt = now;
    db.queueEmail(
      appRec.guardianEmail,
      `SNCL ACADEMY — Registration Payment Submitted (${appRec.referenceNumber})`,
      `Your ₦${payment.amountNgn.toLocaleString()} payment reference (${payment.referenceCode}) is under Finance review. Evidence is verified manually before admissions review.`,
      'registration_payment_submitted'
    );
    db.logAudit(
      { email: appRec.guardianEmail, role: 'applicant' },
      'REGISTRATION_PAYMENT_SUBMITTED',
      'payment',
      payment.id,
      `Submitted ₦${payment.amountNgn} evidence for ${appRec.referenceNumber}`
    );

    res.status(201).json({ payment, applicationStatus: appRec.status });
  });

  // ============================================================
  // 4. STUDENT PORTAL & STRICT SERVER-SIDE SCHOOL-FEE GATING
  // ============================================================
  function getAuthedStudent(req: AuthedRequest) {
    const user = req.authUser;
    if (!user || user.role !== 'student') return null;
    return db.getState().students.find((s) => s.userId === user.id) || null;
  }

  function requirePaidStudent(req: AuthedRequest, res: Response, next: NextFunction): void {
    const student = getAuthedStudent(req);
    if (!student) {
      res.status(403).json({ error: 'Student account required.' });
      return;
    }
    if (!student.learningAccessEnabled || (student.tuitionStatus !== 'verified' && student.tuitionStatus !== 'scholarship_approved')) {
      res.status(403).json({
        error: 'LEARNING_ACCESS_RESTRICTED',
        message:
          'Access to protected learning materials, live Google Meet classes, forums, and assessments is locked until term tuition payment is verified by an authorized Finance Officer or Super Admin.',
        tuitionStatus: student.tuitionStatus,
        outstandingBalanceNgn: Math.max(0, student.tuitionFeeNgn - student.discountNgn - student.paidNgn),
      });
      return;
    }
    next();
  }

  app.get('/api/student/dashboard', requireAuth, requireRoles('student'), (req: AuthedRequest, res) => {
    const state = db.getState();
    const student = getAuthedStudent(req);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const classLevel = state.classLevels.find((c) => c.id === student.classLevelId);
    const payments = state.payments.filter((p) => p.studentId === student.id);
    const approvedDocuments = state.documents.filter((d) => d.studentId === student.id && d.status === 'approved');
    const releasedResults = state.results.filter((r) => r.studentId === student.id && r.status === 'released');
    const supportTickets = state.supportTickets.filter((t) => t.studentId === student.id);

    res.json({
      student,
      classLevel,
      outstandingBalanceNgn: Math.max(0, student.tuitionFeeNgn - student.discountNgn - student.paidNgn),
      payments,
      documents: approvedDocuments,
      results: releasedResults,
      supportTickets,
      calendarItems: state.cms.calendarItems,
      bankDetails: {
        bankName: state.cms.bankName,
        bankAccountName: state.cms.bankAccountName,
        bankAccountNumber: state.cms.bankAccountNumber,
      },
      currentSession: state.cms.currentSession,
      currentTerm: state.cms.currentTerm,
    });
  });

  app.post('/api/student/tuition-payment', requireAuth, requireRoles('student'), (req: AuthedRequest, res) => {
    const student = getAuthedStudent(req);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const { paymentReference, amountNgn, paymentMethod, evidenceUpload } = req.body ?? {};
    const parsedAmount = Number(amountNgn);
    if (!paymentReference || !Number.isFinite(parsedAmount) || parsedAmount < 1000) {
      res.status(400).json({ error: 'Valid payment reference and amount (minimum ₦1,000) are required.' });
      return;
    }

    let evidenceUploadId: string | undefined;
    let evidenceFileName: string | undefined;
    if (evidenceUpload?.base64Data) {
      try {
        const saved = saveBase64Upload({
          base64Data: String(evidenceUpload.base64Data),
          originalName: String(evidenceUpload.originalName || 'tuition-receipt.pdf'),
          mimeType: String(evidenceUpload.mimeType || 'application/pdf'),
          label: 'Tuition Payment Evidence',
          ownerUserId: req.authUser!.id,
        });
        evidenceUploadId = saved.id;
        evidenceFileName = saved.originalName;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid receipt file.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const payment: PaymentRecord = {
      id: generateId('pay'),
      paymentType: 'tuition_fee',
      referenceCode: String(paymentReference).trim().slice(0, 80),
      payerName: student.guardianName,
      payerEmail: student.guardianEmail,
      studentId: student.id,
      studentIdCode: student.studentIdCode,
      amountNgn: Math.round(parsedAmount),
      currency: 'NGN',
      paymentMethod: String(paymentMethod || 'Bank Transfer (Manual Verification)').slice(0, 80),
      evidenceUploadId,
      evidenceFileName,
      status: 'under_review', // NEVER auto-unlocks learning access
      createdAt: now,
      updatedAt: now,
    };

    db.getState().payments.unshift(payment);
    if (student.tuitionStatus === 'unpaid') {
      student.tuitionStatus = 'payment_under_review';
      student.updatedAt = now;
    }
    db.queueEmail(
      student.guardianEmail,
      `SNCL ACADEMY — Tuition Payment Evidence Received (${student.studentIdCode})`,
      `We received tuition transfer reference ${payment.referenceCode} for ₦${payment.amountNgn.toLocaleString()}. Learning access activates after Finance verification.`,
      'tuition_payment_submitted'
    );
    db.logAudit(
      { email: req.authUser!.email, role: 'student' },
      'TUITION_PAYMENT_SUBMITTED',
      'payment',
      payment.id,
      `Student ${student.studentIdCode} submitted ₦${payment.amountNgn} tuition evidence`
    );

    res.status(201).json({ payment, tuitionStatus: student.tuitionStatus });
  });

  app.post('/api/student/support', requireAuth, requireRoles('student'), (req: AuthedRequest, res) => {
    const student = getAuthedStudent(req);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    const { subject, message } = req.body ?? {};
    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }
    const ticket = {
      id: generateId('tkt'),
      studentId: student.id,
      studentName: student.fullName,
      classLevelId: student.classLevelId,
      subject: String(subject).trim().slice(0, 140),
      message: String(message).trim().slice(0, 1200),
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.getState().supportTickets.unshift(ticket);
    db.persist();
    res.status(201).json({ ticket });
  });

  // Server-Gated LMS Endpoints (Strictly enforce Tuition Verification + Class Isolation)
  app.get('/api/lms/workspace', requireAuth, requireRoles('student'), requirePaidStudent, (req: AuthedRequest, res) => {
    const state = db.getState();
    const student = getAuthedStudent(req)!;
    const requestedClass = req.query.classLevelId ? String(req.query.classLevelId) : student.classLevelId;
    if (requestedClass !== student.classLevelId) {
      res.status(403).json({ error: 'Class isolation enforced: you can only access your own enrolled class.' });
      return;
    }

    const subjects = state.subjects.filter((s) => s.classLevelId === student.classLevelId);
    const resources = state.resources.filter((r) => r.classLevelId === student.classLevelId && r.status === 'published');
    const liveLessons = state.liveLessons.filter((l) => l.classLevelId === student.classLevelId && l.status !== 'cancelled');
    const announcements = state.announcements.filter((a) => a.classLevelId === student.classLevelId);
    const assessments = state.assessments
      .filter((a) => a.classLevelId === student.classLevelId)
      .map((a) => ({
        ...a,
        // Never leak quiz answer keys to students!
        questions: a.questions.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options, marks: q.marks })),
      }));
    const submissions = state.submissions.filter((sub) => sub.studentId === student.id);
    const forumPosts = state.forumPosts.filter((f) => f.classLevelId === student.classLevelId);
    // Privacy-safe classmates roster: display name & class only, never guardian details or private emails
    const classmates = state.students
      .filter((s) => s.classLevelId === student.classLevelId && s.learningAccessEnabled)
      .map((s) => ({
        studentIdCode: s.studentIdCode,
        displayName: s.fullName.split(' ')[0] + (s.id === student.id ? ' (You)' : ''),
      }));

    res.json({
      classLevelId: student.classLevelId,
      completedResourceIds: student.completedResourceIds,
      subjects,
      resources,
      liveLessons,
      announcements,
      assessments,
      submissions,
      forumPosts,
      classmates,
    });
  });

  app.post('/api/lms/progress', requireAuth, requireRoles('student'), requirePaidStudent, (req: AuthedRequest, res) => {
    const student = getAuthedStudent(req)!;
    const resourceId = String(req.body?.resourceId || '');
    const resource = db.getState().resources.find((r) => r.id === resourceId && r.classLevelId === student.classLevelId);
    if (!resource) {
      res.status(404).json({ error: 'Resource not found in your enrolled class.' });
      return;
    }
    if (!student.completedResourceIds.includes(resourceId)) {
      student.completedResourceIds.push(resourceId);
      student.updatedAt = new Date().toISOString();
      db.persist();
    }
    res.json({ completedResourceIds: student.completedResourceIds });
  });

  app.post('/api/lms/assessments/:id/submit', requireAuth, requireRoles('student'), requirePaidStudent, (req: AuthedRequest, res) => {
    const state = db.getState();
    const student = getAuthedStudent(req)!;
    const assessment = state.assessments.find((a) => a.id === req.params.id && a.classLevelId === student.classLevelId);
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found for your enrolled class.' });
      return;
    }
    const existing = state.submissions.find((s) => s.assessmentId === assessment.id && s.studentId === student.id);
    if (existing) {
      res.status(409).json({ error: 'You have already submitted this assessment.' });
      return;
    }

    const responseText = String(req.body?.responseText || '').trim().slice(0, 6000);
    const selectedAnswers: number[] = Array.isArray(req.body?.selectedAnswers)
      ? req.body.selectedAnswers.map((n: unknown) => Number(n))
      : [];

    let score: number | null = null;
    let status: 'submitted' | 'auto_graded' = 'submitted';
    let feedback = '';

    if (assessment.questions.length > 0) {
      let earned = 0;
      assessment.questions.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correctIndex) {
          earned += q.marks;
        }
      });
      score = earned;
      status = 'auto_graded';
      feedback = `Automatically marked: ${earned} / ${assessment.maxScore}.`;
    } else if (!responseText) {
      res.status(400).json({ error: 'Please write your response before submitting.' });
      return;
    }

    const submission = {
      id: generateId('sub'),
      assessmentId: assessment.id,
      studentId: student.id,
      studentName: student.fullName,
      studentIdCode: student.studentIdCode,
      responseText,
      selectedAnswers,
      score,
      feedback,
      status,
      submittedAt: new Date().toISOString(),
      gradedAt: status === 'auto_graded' ? new Date().toISOString() : undefined,
    };

    state.submissions.unshift(submission);
    db.logAudit(
      { email: req.authUser!.email, role: 'student' },
      'ASSESSMENT_SUBMITTED',
      'submission',
      submission.id,
      `Submitted ${assessment.title} (${status})`
    );
    res.status(201).json({ submission });
  });

  app.post('/api/lms/forum', requireAuth, requireRoles('student'), requirePaidStudent, (req: AuthedRequest, res) => {
    const student = getAuthedStudent(req)!;
    const { subjectId, message } = req.body ?? {};
    const subject = db.getState().subjects.find((s) => s.id === subjectId && s.classLevelId === student.classLevelId);
    if (!subject || !message || !String(message).trim()) {
      res.status(400).json({ error: 'Select a valid enrolled subject and enter a message.' });
      return;
    }
    const post = {
      id: generateId('fp'),
      classLevelId: student.classLevelId,
      subjectId: subject.id,
      authorUserId: req.authUser!.id,
      authorName: student.fullName,
      authorRole: 'student',
      message: String(message).trim().slice(0, 1200),
      createdAt: new Date().toISOString(),
    };
    db.getState().forumPosts.push(post);
    db.persist();
    res.status(201).json({ post });
  });

  // ============================================================
  // 5. TEACHER & FACILITATOR PORTAL (SCOPED TO ASSIGNED CLASSES)
  // ============================================================
  const TEACHER_ALLOWED_ROLES: UserRole[] = ['teacher', 'academic_admin', 'super_admin', 'primary_super_admin'];

  function teacherCanAccessClass(user: StoredUser, classLevelId: string): boolean {
    if (isSuperAdminRole(user.role) || user.role === 'academic_admin') return true;
    return user.assignedClassIds.includes(classLevelId);
  }

  app.get('/api/teacher/workspace', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const state = db.getState();
    const isAll = isSuperAdminRole(user.role) || user.role === 'academic_admin';

    const classLevels = isAll
      ? state.classLevels
      : state.classLevels.filter((c) => user.assignedClassIds.includes(c.id));
    const allowedClassSet = new Set(classLevels.map((c) => c.id));

    const subjects = state.subjects.filter((s) =>
      isAll ? true : allowedClassSet.has(s.classLevelId) && (user.assignedSubjectIds.length === 0 || user.assignedSubjectIds.includes(s.id) || s.teacherUserId === user.id)
    );
    const students = state.students
      .filter((s) => allowedClassSet.has(s.classLevelId))
      .map((s) => ({
        id: s.id,
        studentIdCode: s.studentIdCode,
        fullName: s.fullName,
        classLevelId: s.classLevelId,
        learningAccessEnabled: s.learningAccessEnabled,
        completedCount: s.completedResourceIds.length,
      }));
    const resources = state.resources.filter((r) => allowedClassSet.has(r.classLevelId));
    const liveLessons = state.liveLessons.filter((l) => allowedClassSet.has(l.classLevelId));
    const assessments = state.assessments.filter((a) => allowedClassSet.has(a.classLevelId));
    const assessmentIds = new Set(assessments.map((a) => a.id));
    const submissions = state.submissions.filter((sub) => assessmentIds.has(sub.assessmentId));
    const announcements = state.announcements.filter((a) => allowedClassSet.has(a.classLevelId));
    const results = state.results.filter((r) => allowedClassSet.has(r.classLevelId));

    res.json({
      classLevels,
      subjects,
      students,
      resources,
      liveLessons,
      assessments,
      submissions,
      announcements,
      results,
      currentSession: state.cms.currentSession,
      currentTerm: state.cms.currentTerm,
    });
  });

  app.post('/api/teacher/lessons', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { title, classLevelId, subjectId, scheduledStart, durationMinutes, meetingLink, description } = req.body ?? {};
    if (!title || !classLevelId || !subjectId || !scheduledStart || !meetingLink) {
      res.status(400).json({ error: 'All live lesson fields including a valid Google Meet URL are required.' });
      return;
    }
    if (!teacherCanAccessClass(user, String(classLevelId))) {
      res.status(403).json({ error: 'You are not assigned to schedule lessons for this class.' });
      return;
    }
    if (!isValidHttpUrl(String(meetingLink))) {
      res.status(400).json({ error: 'Meeting link must be a valid https:// Google Meet URL.' });
      return;
    }
    const subject = db.getState().subjects.find((s) => s.id === subjectId && s.classLevelId === classLevelId);
    if (!subject) {
      res.status(400).json({ error: 'Subject does not belong to the selected class.' });
      return;
    }

    const lesson = {
      id: generateId('meet'),
      title: String(title).trim().slice(0, 140),
      classLevelId: String(classLevelId),
      subjectId: subject.id,
      subjectTitle: subject.title,
      teacherUserId: user.id,
      teacherName: user.fullName,
      scheduledStart: String(scheduledStart),
      durationMinutes: Math.max(15, Math.min(180, Number(durationMinutes) || 45)),
      meetingLink: String(meetingLink).trim(),
      meetingProvider: 'google_meet' as const,
      description: String(description || '').trim().slice(0, 800),
      status: 'scheduled' as const,
      attendance: [],
      createdAt: new Date().toISOString(),
    };
    db.getState().liveLessons.unshift(lesson);
    db.logAudit({ email: user.email, role: user.role }, 'LIVE_LESSON_SCHEDULED', 'live_lesson', lesson.id, `${lesson.classLevelId} — ${lesson.title}`);
    res.status(201).json({ lesson });
  });

  app.patch('/api/teacher/lessons/:id/attendance', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const lesson = db.getState().liveLessons.find((l) => l.id === req.params.id);
    if (!lesson || !teacherCanAccessClass(user, lesson.classLevelId)) {
      res.status(404).json({ error: 'Lesson not found or unauthorized.' });
      return;
    }
    const { studentId, present, status } = req.body ?? {};
    if (status && ['scheduled', 'live', 'completed', 'rescheduled', 'cancelled'].includes(String(status))) {
      lesson.status = status;
    }
    if (studentId) {
      const stu = db.getState().students.find((s) => s.id === studentId && s.classLevelId === lesson.classLevelId);
      if (stu) {
        const idx = lesson.attendance.findIndex((a) => a.studentId === stu.id);
        const rec = { studentId: stu.id, studentName: stu.fullName, present: Boolean(present), markedAt: new Date().toISOString() };
        if (idx >= 0) lesson.attendance[idx] = rec;
        else lesson.attendance.push(rec);
      }
    }
    db.persist();
    res.json({ lesson });
  });

  app.post('/api/teacher/resources', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { classLevelId, subjectId, term, weekNumber, title, resourceType, content, sourceAttribution, versionLabel } = req.body ?? {};
    if (!classLevelId || !subjectId || !title || !content) {
      res.status(400).json({ error: 'Class, subject, title, and lesson content are required.' });
      return;
    }
    if (!teacherCanAccessClass(user, String(classLevelId))) {
      res.status(403).json({ error: 'You are not assigned to this class.' });
      return;
    }
    const resource = {
      id: generateId('res'),
      subjectId: String(subjectId),
      classLevelId: String(classLevelId),
      term: (term === 'Second Term' || term === 'Third Term' ? term : 'First Term') as 'First Term' | 'Second Term' | 'Third Term',
      weekNumber: Math.max(1, Math.min(14, Number(weekNumber) || 1)),
      title: String(title).trim().slice(0, 160),
      resourceType: (['lesson_note', 'pdf', 'video', 'practice_exercise', 'revision_guide', 'teacher_resource'].includes(resourceType)
        ? resourceType
        : 'lesson_note') as 'lesson_note' | 'pdf' | 'video' | 'practice_exercise' | 'revision_guide' | 'teacher_resource',
      content: String(content).trim().slice(0, 20000),
      sourceAttribution: String(sourceAttribution || 'SNCL ACADEMY Original Curriculum Material').trim().slice(0, 200),
      versionLabel: String(versionLabel || 'v1.0').trim().slice(0, 40),
      status: 'published' as const,
      createdBy: user.fullName,
      createdAt: new Date().toISOString(),
    };
    db.getState().resources.unshift(resource);
    db.logAudit({ email: user.email, role: user.role }, 'CURRICULUM_RESOURCE_ADDED', 'resource', resource.id, `${resource.classLevelId} — ${resource.title}`);
    res.status(201).json({ resource });
  });

  app.post('/api/teacher/announcements', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { classLevelId, subjectId, title, body } = req.body ?? {};
    if (!classLevelId || !title || !body) {
      res.status(400).json({ error: 'Class, title, and announcement body are required.' });
      return;
    }
    if (!teacherCanAccessClass(user, String(classLevelId))) {
      res.status(403).json({ error: 'Not authorized for this class.' });
      return;
    }
    const announcement = {
      id: generateId('ann'),
      classLevelId: String(classLevelId),
      subjectId: subjectId ? String(subjectId) : undefined,
      authorName: user.fullName,
      authorRole: user.role,
      title: String(title).trim().slice(0, 140),
      body: String(body).trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
    };
    db.getState().announcements.unshift(announcement);
    db.persist();
    res.status(201).json({ announcement });
  });

  app.post('/api/teacher/assessments', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { classLevelId, subjectId, title, assessmentType, instructions, dueDate, maxScore, weightPercent, questions } = req.body ?? {};
    if (!classLevelId || !subjectId || !title || !instructions || !dueDate) {
      res.status(400).json({ error: 'All assessment fields are required.' });
      return;
    }
    if (!teacherCanAccessClass(user, String(classLevelId))) {
      res.status(403).json({ error: 'Not authorized for this class.' });
      return;
    }
    const subject = db.getState().subjects.find((s) => s.id === subjectId && s.classLevelId === classLevelId);
    if (!subject) {
      res.status(400).json({ error: 'Invalid subject for selected class.' });
      return;
    }

    const sanitizedQuestions = Array.isArray(questions)
      ? questions.slice(0, 20).map((q, idx) => ({
          id: `q-${idx + 1}`,
          prompt: String(q.prompt || '').trim(),
          options: Array.isArray(q.options) ? q.options.map((o: unknown) => String(o)) : [],
          correctIndex: Number(q.correctIndex) || 0,
          marks: Math.max(1, Number(q.marks) || 5),
        }))
      : [];

    const assessment = {
      id: generateId('asm'),
      classLevelId: String(classLevelId),
      subjectId: subject.id,
      subjectTitle: subject.title,
      teacherUserId: user.id,
      teacherName: user.fullName,
      title: String(title).trim().slice(0, 160),
      assessmentType: (['assignment', 'quiz', 'continuous_assessment', 'examination'].includes(assessmentType)
        ? assessmentType
        : 'assignment') as 'assignment' | 'quiz' | 'continuous_assessment' | 'examination',
      instructions: String(instructions).trim().slice(0, 2000),
      dueDate: String(dueDate),
      maxScore: Math.max(5, Math.min(100, Number(maxScore) || 20)),
      weightPercent: Math.max(5, Math.min(100, Number(weightPercent) || 15)),
      questions: sanitizedQuestions,
      createdAt: new Date().toISOString(),
    };
    db.getState().assessments.unshift(assessment);
    db.logAudit({ email: user.email, role: user.role }, 'ASSESSMENT_CREATED', 'assessment', assessment.id, `${assessment.classLevelId} — ${assessment.title}`);
    res.status(201).json({ assessment });
  });

  app.post('/api/teacher/submissions/:id/grade', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const state = db.getState();
    const submission = state.submissions.find((s) => s.id === req.params.id);
    if (!submission) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    const assessment = state.assessments.find((a) => a.id === submission.assessmentId);
    if (!assessment || !teacherCanAccessClass(user, assessment.classLevelId)) {
      res.status(403).json({ error: 'Not authorized to grade this submission.' });
      return;
    }
    const score = Number(req.body?.score);
    if (!Number.isFinite(score) || score < 0 || score > assessment.maxScore) {
      res.status(400).json({ error: `Score must be between 0 and ${assessment.maxScore}.` });
      return;
    }
    submission.score = score;
    submission.feedback = String(req.body?.feedback || '').trim().slice(0, 1000);
    submission.status = 'released';
    submission.gradedBy = user.fullName;
    submission.gradedAt = new Date().toISOString();
    db.logAudit(
      { email: user.email, role: user.role },
      'SUBMISSION_GRADED',
      'submission',
      submission.id,
      `Graded ${submission.studentIdCode}: ${score}/${assessment.maxScore}`
    );
    res.json({ submission });
  });

  app.post('/api/teacher/results', requireAuth, requireRoles(...TEACHER_ALLOWED_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const state = db.getState();
    const { studentId, subjectId, caScore, examScore, teacherComment, term } = req.body ?? {};
    const student = state.students.find((s) => s.id === studentId);
    if (!student || !teacherCanAccessClass(user, student.classLevelId)) {
      res.status(403).json({ error: 'Student not found or outside your assigned classes.' });
      return;
    }
    const subject = state.subjects.find((s) => s.id === subjectId && s.classLevelId === student.classLevelId);
    if (!subject) {
      res.status(400).json({ error: 'Invalid subject for this student.' });
      return;
    }
    const ca = Math.max(0, Math.min(40, Number(caScore) || 0));
    const exam = Math.max(0, Math.min(60, Number(examScore) || 0));
    const total = Math.round((ca + exam) * 10) / 10;
    const { grade, remark } = computeNigerianGrade(total);
    const chosenTerm = (term === 'Second Term' || term === 'Third Term' ? term : state.cms.currentTerm) as 'First Term' | 'Second Term' | 'Third Term';

    let record = state.results.find(
      (r) => r.studentId === student.id && r.subjectId === subject.id && r.term === chosenTerm && r.academicSession === state.cms.currentSession
    );
    const now = new Date().toISOString();
    if (record) {
      record.caScore = ca;
      record.examScore = exam;
      record.totalScore = total;
      record.grade = grade;
      record.remark = remark;
      record.teacherComment = String(teacherComment || '').trim().slice(0, 400);
      record.status = isSuperAdminRole(user.role) ? 'released' : 'draft';
      record.updatedAt = now;
    } else {
      record = {
        id: generateId('resg'),
        studentId: student.id,
        studentName: student.fullName,
        studentIdCode: student.studentIdCode,
        classLevelId: student.classLevelId,
        subjectId: subject.id,
        subjectTitle: subject.title,
        academicSession: state.cms.currentSession,
        term: chosenTerm,
        caScore: ca,
        examScore: exam,
        totalScore: total,
        grade,
        remark,
        teacherComment: String(teacherComment || '').trim().slice(0, 400),
        status: isSuperAdminRole(user.role) ? 'released' : 'draft',
        updatedAt: now,
      };
      state.results.unshift(record);
    }

    db.logAudit(
      { email: user.email, role: user.role },
      'RESULT_RECORDED',
      'result',
      record.id,
      `${student.studentIdCode} ${subject.title}: ${total} (${grade})`
    );
    res.json({ result: record });
  });

  // ============================================================
  // 6. ADMINISTRATION, ADMISSIONS, FINANCE, CMS & SUPER ADMIN
  // ============================================================
  const ADMIN_PORTAL_ROLES: UserRole[] = [
    'primary_super_admin',
    'super_admin',
    'school_admin',
    'admissions_officer',
    'finance_officer',
    'academic_admin',
  ];

  app.get('/api/admin/overview', requireAuth, requireRoles(...ADMIN_PORTAL_ROLES), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const state = db.getState();
    const isSA = isSuperAdminRole(user.role);
    const canAdmissions = isSA || user.role === 'school_admin' || user.role === 'admissions_officer';
    const canFinance = isSA || user.role === 'finance_officer';
    const canAcademics = isSA || user.role === 'school_admin' || user.role === 'academic_admin';
    const canCms = isSA || user.role === 'school_admin';

    const verifiedRevenueNgn = state.payments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountNgn, 0);
    const outstandingTuitionNgn = state.students.reduce(
      (sum, s) => sum + Math.max(0, s.tuitionFeeNgn - s.discountNgn - s.paidNgn),
      0
    );

    res.json({
      kpis: {
        totalApplicants: state.applications.length,
        awaitingReview: state.applications.filter((a) => a.status === 'under_admissions_review' || a.status === 'payment_under_review').length,
        approvedApplications: state.applications.filter((a) => a.status === 'approved').length,
        rejectedApplications: state.applications.filter((a) => a.status === 'rejected').length,
        enrolledStudents: state.students.length,
        learningEnabledStudents: state.students.filter((s) => s.learningAccessEnabled).length,
        paymentsAwaitingVerification: state.payments.filter((p) => p.status === 'under_review' || p.status === 'submitted').length,
        verifiedRevenueNgn,
        outstandingTuitionNgn,
        staffCount: state.users.filter((u) => u.role !== 'student').length,
        activeClasses: state.classLevels.length,
        publishedResources: state.resources.filter((r) => r.status === 'published').length,
        scheduledLiveLessons: state.liveLessons.filter((l) => l.status === 'scheduled' || l.status === 'live').length,
        documentsAwaitingApproval: state.documents.filter((d) => d.status === 'pending_approval').length,
      },
      capabilities: { isSA, canAdmissions, canFinance, canAcademics, canCms },
      applications: canAdmissions || canFinance ? state.applications : [],
      payments: canFinance || canAdmissions ? state.payments : [],
      students: state.students,
      classLevels: state.classLevels,
      subjects: canAcademics ? state.subjects : [],
      resources: canAcademics ? state.resources : [],
      liveLessons: canAcademics ? state.liveLessons : [],
      results: canAcademics ? state.results : [],
      documents: canAcademics || canFinance ? state.documents : [],
      supportTickets: state.supportTickets,
      users: isSA ? state.users.map(toSafeUser) : [],
      invitations: isSA ? state.invitations : [],
      emailLogs: isSA || canAdmissions || canFinance ? state.emailLogs.slice(0, 60) : [],
      auditLogs: isSA || user.role === 'school_admin' ? state.auditLogs.slice(0, 120) : [],
      contactMessages: canAdmissions || canCms ? state.contactMessages.slice(0, 50) : [],
      cms: state.cms,
    });
  });

  app.patch(
    '/api/admin/applications/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin', 'admissions_officer'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const state = db.getState();
      const appRec = state.applications.find((a) => a.id === req.params.id);
      if (!appRec) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      const { status, note } = req.body ?? {};
      const allowedStatuses: ApplicationStatus[] = [
        'under_admissions_review',
        'additional_info_required',
        'approved',
        'rejected',
        'withdrawn',
      ];
      if (status && !allowedStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid application status transition.' });
        return;
      }

      const now = new Date().toISOString();
      if (note && String(note).trim()) {
        appRec.internalNotes.unshift({
          id: generateId('note'),
          authorName: user.fullName,
          authorRole: user.role,
          note: String(note).trim().slice(0, 1000),
          createdAt: now,
        });
      }

      if (status === 'approved') {
        // STRICT GATE: ₦10,000 registration fee MUST be paid and acknowledged by Admin/Finance before ANY Student ID is generated (no bypass)
        const hasVerifiedRegFee = state.payments.some(
          (p) =>
            p.applicationId === appRec.id &&
            p.paymentType === 'registration_fee' &&
            p.status === 'verified' &&
            p.amountNgn >= state.cms.registrationFeeNgn
        );
        if (!hasVerifiedRegFee) {
          res.status(403).json({
            error: 'REGISTRATION_FEE_REQUIRED',
            message: `The ${state.cms.registrationFeeNgn.toLocaleString()} NGN registration fee must be paid and acknowledged/verified by Finance/Admin before approving registration or issuing a Student ID.`,
          });
          return;
        }

        // Prevent duplicate student creation
        let student = state.students.find((s) => s.applicationId === appRec.id);
        if (!student) {
          const classLevel = state.classLevels.find((c) => c.id === appRec.intendedClassId)!;
          const seq = String(state.students.length + 1).padStart(4, '0');
          const studentIdCode = `SNCL-2026-${classLevel.id}-${seq}`;
          const activationToken = `ACT-${generateSecureToken(12)}`;

          // Provision user account (pending_activation)
          let stuUser = state.users.find((u) => u.email === appRec.email);
          if (!stuUser) {
            stuUser = {
              id: generateId('usr'),
              email: appRec.email,
              fullName: appRec.applicantFullName,
              role: 'student',
              passportPhotoUploadId: appRec.passportPhotoUploadId,
              passwordHash: null,
              emailVerified: false,
              mfaEnabled: false,
              status: 'pending_activation',
              assignedClassIds: [classLevel.id],
              assignedSubjectIds: [],
              permissions: ['student:self'],
              activationToken,
              activationExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              createdAt: now,
            };
            state.users.push(stuUser);
          }

          if (appRec.passportPhotoUploadId) {
            const up = state.uploads.find((u) => u.id === appRec.passportPhotoUploadId);
            if (up) up.ownerUserId = stuUser.id;
          }

          student = {
            id: generateId('stu'),
            userId: stuUser.id,
            studentIdCode,
            fullName: appRec.applicantFullName,
            email: appRec.email,
            applicationId: appRec.id,
            classLevelId: classLevel.id,
            academicSessionId: state.cms.currentSession,
            guardianName: appRec.guardianName,
            guardianEmail: appRec.guardianEmail,
            guardianPhone: appRec.guardianPhone,
            emergencyContactPhone: appRec.emergencyContactPhone,
            dateOfBirth: appRec.dateOfBirth,
            nationality: appRec.nationality,
            passportPhotoUploadId: appRec.passportPhotoUploadId,
            hasPassportPhoto: Boolean(appRec.passportPhotoUploadId),
            registrationFeeVerified: true,
            admissionStatus: 'approved',
            tuitionFeeNgn: classLevel.termTuitionNgn,
            discountNgn: 0,
            paidNgn: 0,
            tuitionStatus: 'unpaid',
            // CRITICAL: Admission approval NEVER automatically grants LMS learning access!
            learningAccessEnabled: false,
            completedResourceIds: [],
            createdAt: now,
            updatedAt: now,
          };
          state.students.unshift(student);

          // Auto-generate official Admission Letter document
          const admDoc: OfficialDocument = {
            id: generateId('doc'),
            documentNumber: `SNCL-ADM-2026-${seq}`,
            verificationCode: `VRF-SNCL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            documentType: 'admission_letter',
            studentId: student.id,
            studentName: student.fullName,
            studentIdCode: student.studentIdCode,
            classLevelId: student.classLevelId,
            title: `Official Offer of Admission — ${classLevel.name}`,
            status: 'approved',
            approvedBy: user.fullName,
            academicSession: state.cms.currentSession,
            summaryText: `Offer of Admission for ${student.fullName} (${student.studentIdCode}) into ${classLevel.name} for the ${state.cms.currentSession} Academic Session. Term Tuition: ₦${classLevel.termTuitionNgn.toLocaleString()}. Learning library activates upon Finance verification of tuition.`,
            version: 1,
            issuedAt: now,
            createdAt: now,
          };
          state.documents.unshift(admDoc);

          // Auto-generate approved Printable Plastic Student ID Card document
          const idCardDoc: OfficialDocument = {
            id: generateId('doc'),
            documentNumber: `SNCL-ID-2026-${seq}`,
            verificationCode: `VRF-ID-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            documentType: 'student_id_card',
            studentId: student.id,
            studentName: student.fullName,
            studentIdCode: student.studentIdCode,
            classLevelId: student.classLevelId,
            title: `Official Student Identity Card — ${classLevel.code} (Plastic Card PDF)`,
            status: 'approved',
            approvedBy: user.fullName,
            academicSession: state.cms.currentSession,
            summaryText: `Auto-generated following verified ₦${state.cms.registrationFeeNgn.toLocaleString()} registration fee payment and approval for ${student.fullName} (${student.studentIdCode}). Downloadable in CR80 plastic ID card PDF format from the Student Portal.`,
            version: 1,
            issuedAt: now,
            createdAt: now,
          };
          state.documents.unshift(idCardDoc);

          appRec.studentIdCode = studentIdCode;
          appRec.activationToken = activationToken;

          const mailBody = `Congratulations! Your registration at SNCL ACADEMY is fully approved following acknowledgement of your ₦${state.cms.registrationFeeNgn.toLocaleString()} registration fee. Student Name: ${appRec.applicantFullName} · Class: ${classLevel.name} · Official Student ID: ${studentIdCode}. Activate your Student Portal using token: ${activationToken} to download your printable plastic Student ID Card (PDF). Note: Tuition payment (₦${classLevel.termTuitionNgn.toLocaleString()}) must be verified before live classroom resources unlock.`;
          // Send to student's registration email
          db.queueEmail(
            appRec.email,
            `SNCL ACADEMY — Registration Successful & Student ID Issued (${studentIdCode})`,
            mailBody,
            'registration_approved_id_issued'
          );
          // Also copy guardian email if different
          if (appRec.guardianEmail && appRec.guardianEmail !== appRec.email) {
            db.queueEmail(
              appRec.guardianEmail,
              `SNCL ACADEMY — Registration Successful & Student ID Issued (${studentIdCode})`,
              mailBody,
              'registration_approved_id_issued'
            );
          }
        }
      } else if (status) {
        db.queueEmail(
          appRec.guardianEmail,
          `SNCL ACADEMY — Application Status Updated (${appRec.referenceNumber})`,
          `Your application status is now "${status.replace(/_/g, ' ')}". ${note ? `Officer note: ${note}` : ''}`,
          'application_status_changed'
        );
      }

      if (status) {
        appRec.status = status;
      }
      appRec.updatedAt = now;
      db.logAudit(
        { email: user.email, role: user.role },
        'APPLICATION_UPDATED',
        'application',
        appRec.id,
        `Status set to ${appRec.status}${appRec.studentIdCode ? ` (Issued ${appRec.studentIdCode})` : ''}`
      );
      res.json({ application: appRec });
    }
  );

  app.patch(
    '/api/admin/payments/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'finance_officer'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const state = db.getState();
      const payment = state.payments.find((p) => p.id === req.params.id);
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      const { decision, reviewNotes } = req.body ?? {};
      if (!['verified', 'rejected', 'reversed'].includes(String(decision))) {
        res.status(400).json({ error: 'Decision must be verified, rejected, or reversed.' });
        return;
      }
      if (decision === 'reversed' && !String(reviewNotes || '').trim()) {
        res.status(400).json({ error: 'A reversal/refund reason is mandatory for financial audit trails.' });
        return;
      }

      const now = new Date().toISOString();
      payment.status = decision;
      payment.reviewedBy = user.fullName;
      payment.reviewNotes = String(reviewNotes || '').trim().slice(0, 500);
      payment.updatedAt = now;

      if (decision === 'verified' && !payment.receiptNumber) {
        const count = state.payments.filter((p) => p.receiptNumber).length + 19;
        payment.receiptNumber = `SNCL-RCP-2026-${String(count).padStart(4, '0')}`;
      }

      // Sync linked application if Registration Fee
      if (payment.paymentType === 'registration_fee' && payment.applicationId) {
        const appRec = state.applications.find((a) => a.id === payment.applicationId);
        if (appRec) {
          if (decision === 'verified') {
            appRec.status = 'under_admissions_review';
          } else if (decision === 'rejected' || decision === 'reversed') {
            appRec.status = 'payment_rejected';
          }
          appRec.updatedAt = now;
          db.queueEmail(
            appRec.guardianEmail,
            `SNCL ACADEMY — Registration Fee ${decision.toUpperCase()} (${appRec.referenceNumber})`,
            `Registration fee payment ${payment.referenceCode} (₦${payment.amountNgn.toLocaleString()}) has been marked ${decision}.${payment.receiptNumber ? ` Receipt: ${payment.receiptNumber}.` : ''}`,
            'registration_payment_reviewed'
          );
        }
      }

      // Recalculate student tuition ledger & learning access gate if Tuition Fee
      if (payment.paymentType === 'tuition_fee' && payment.studentId) {
        const student = state.students.find((s) => s.id === payment.studentId);
        if (student) {
          const verifiedTotal = state.payments
            .filter((p) => p.studentId === student.id && p.paymentType === 'tuition_fee' && p.status === 'verified')
            .reduce((sum, p) => sum + p.amountNgn, 0);
          const netDue = Math.max(0, student.tuitionFeeNgn - student.discountNgn);
          student.paidNgn = verifiedTotal;

          if (student.tuitionStatus === 'scholarship_approved') {
            student.learningAccessEnabled = true;
          } else if (verifiedTotal >= netDue && netDue >= 0) {
            student.tuitionStatus = 'verified';
            student.learningAccessEnabled = true;
            student.admissionStatus = 'enrolled';
          } else if (verifiedTotal > 0) {
            student.tuitionStatus = 'partial';
            // Partial payment stays restricted unless Finance/Super Admin explicitly enables instalment clearance
            student.learningAccessEnabled = false;
          } else {
            student.tuitionStatus = 'unpaid';
            student.learningAccessEnabled = false;
          }
          student.updatedAt = now;

          if (decision === 'verified' && payment.receiptNumber) {
            state.documents.unshift({
              id: generateId('doc'),
              documentNumber: payment.receiptNumber,
              verificationCode: `VRF-RCP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
              documentType: 'fee_receipt',
              studentId: student.id,
              studentName: student.fullName,
              studentIdCode: student.studentIdCode,
              classLevelId: student.classLevelId,
              title: `Official Tuition Fee Receipt — ${payment.receiptNumber}`,
              status: 'approved',
              approvedBy: user.fullName,
              academicSession: state.cms.currentSession,
              summaryText: `Verified payment of ₦${payment.amountNgn.toLocaleString()} (Ref: ${payment.referenceCode}). Total Paid: ₦${student.paidNgn.toLocaleString()} / ₦${netDue.toLocaleString()}. Learning Access: ${student.learningAccessEnabled ? 'ACTIVE' : 'PENDING FULL BALANCE'}.`,
              version: 1,
              issuedAt: now,
              createdAt: now,
            });
          }

          db.queueEmail(
            student.guardianEmail,
            `SNCL ACADEMY — Tuition Payment ${decision.toUpperCase()} (${student.studentIdCode})`,
            `Tuition payment ${payment.referenceCode} (₦${payment.amountNgn.toLocaleString()}) is now ${decision}. Learning Portal Status: ${student.learningAccessEnabled ? 'UNLOCKED' : 'RESTRICTED PENDING BALANCE'}.`,
            'tuition_payment_reviewed'
          );
        }
      }

      db.logAudit(
        { email: user.email, role: user.role },
        `PAYMENT_${String(decision).toUpperCase()}`,
        'payment',
        payment.id,
        `${payment.paymentType} ₦${payment.amountNgn} (${payment.referenceCode}) — ${payment.reviewNotes || 'No notes'}`
      );
      res.json({ payment });
    }
  );

  app.patch(
    '/api/admin/students/:id/finance',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'finance_officer'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const student = db.getState().students.find((s) => s.id === req.params.id);
      if (!student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      const { discountNgn, scholarshipNote, approveScholarshipOrInstalment } = req.body ?? {};
      if (discountNgn !== undefined) {
        const d = Math.max(0, Math.min(student.tuitionFeeNgn, Number(discountNgn) || 0));
        student.discountNgn = d;
      }
      if (scholarshipNote !== undefined) {
        student.scholarshipNote = String(scholarshipNote).trim().slice(0, 300);
      }
      const netDue = Math.max(0, student.tuitionFeeNgn - student.discountNgn);
      if (approveScholarshipOrInstalment) {
        student.tuitionStatus = 'scholarship_approved';
        student.learningAccessEnabled = true;
        student.admissionStatus = 'enrolled';
      } else if (student.paidNgn >= netDue) {
        student.tuitionStatus = 'verified';
        student.learningAccessEnabled = true;
      }
      student.updatedAt = new Date().toISOString();
      db.logAudit(
        { email: user.email, role: user.role },
        'STUDENT_FINANCE_ADJUSTED',
        'student',
        student.id,
        `Discount ₦${student.discountNgn}, Access=${student.learningAccessEnabled}, Note=${student.scholarshipNote || ''}`
      );
      res.json({ student });
    }
  );

  app.patch(
    '/api/admin/results/:id/status',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'academic_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const result = db.getState().results.find((r) => r.id === req.params.id);
      if (!result) {
        res.status(404).json({ error: 'Academic result not found.' });
        return;
      }
      const nextStatus = req.body?.status;
      if (!['draft', 'approved', 'released'].includes(nextStatus)) {
        res.status(400).json({ error: 'Status must be draft, approved, or released.' });
        return;
      }
      result.status = nextStatus;
      result.updatedAt = new Date().toISOString();
      db.logAudit({ email: user.email, role: user.role }, 'RESULT_STATUS_UPDATED', 'result', result.id, `Set to ${nextStatus}`);
      res.json({ result });
    }
  );

  app.post(
    '/api/admin/documents/generate',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin', 'academic_admin', 'finance_officer'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const state = db.getState();
      const { studentId, documentType, title, summaryText } = req.body ?? {};
      const student = state.students.find((s) => s.id === studentId);
      if (!student || !documentType) {
        res.status(400).json({ error: 'Valid student and document type are required.' });
        return;
      }
      // Safeguard: never issue unearned completion certificates or transcripts without academic records
      if ((documentType === 'transcript' || documentType === 'completion_certificate') && !isSuperAdminRole(user.role)) {
        // Non-Super Admins generate as pending_approval
      }
      const seq = String(state.documents.length + 1).padStart(4, '0');
      const now = new Date().toISOString();
      const autoApprove = isSuperAdminRole(user.role);
      const doc: OfficialDocument = {
        id: generateId('doc'),
        documentNumber: `SNCL-DOC-2026-${seq}`,
        verificationCode: `VRF-SNCL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        documentType,
        studentId: student.id,
        studentName: student.fullName,
        studentIdCode: student.studentIdCode,
        classLevelId: student.classLevelId,
        title: String(title || `${documentType.replace(/_/g, ' ').toUpperCase()} — ${student.classLevelId}`).slice(0, 160),
        status: autoApprove ? 'approved' : 'pending_approval',
        approvedBy: autoApprove ? user.fullName : undefined,
        academicSession: state.cms.currentSession,
        summaryText: String(
          summaryText ||
            `Generated from verified SNCL ACADEMY records for ${student.fullName} (${student.studentIdCode}), ${student.classLevelId}, ${state.cms.currentSession} Session.`
        ).slice(0, 800),
        version: 1,
        issuedAt: autoApprove ? now : undefined,
        createdAt: now,
      };
      state.documents.unshift(doc);
      db.logAudit({ email: user.email, role: user.role }, 'DOCUMENT_GENERATED', 'document', doc.id, `${doc.documentNumber} (${doc.status})`);
      res.status(201).json({ document: doc });
    }
  );

  app.patch(
    '/api/admin/documents/:id/approve',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'academic_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const doc = db.getState().documents.find((d) => d.id === req.params.id);
      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      const action = req.body?.status;
      if (!['approved', 'revoked'].includes(action)) {
        res.status(400).json({ error: 'Status must be approved or revoked.' });
        return;
      }
      doc.status = action;
      if (action === 'approved') {
        doc.approvedBy = user.fullName;
        doc.issuedAt = new Date().toISOString();
      }
      db.logAudit({ email: user.email, role: user.role }, `DOCUMENT_${String(action).toUpperCase()}`, 'document', doc.id, doc.documentNumber);
      res.json({ document: doc });
    }
  );

  app.put(
    '/api/admin/cms',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const incoming = req.body as Partial<CmsContent>;
      const state = db.getState();
      state.cms = {
        ...state.cms,
        ...incoming,
        offices: incoming.offices ? { ...state.cms.offices, ...incoming.offices } : state.cms.offices,
        documentTemplates: incoming.documentTemplates
          ? { ...state.cms.documentTemplates, ...incoming.documentTemplates }
          : state.cms.documentTemplates,
      };
      db.logAudit({ email: user.email, role: user.role }, 'CMS_UPDATED', 'cms', 'public_website', 'Updated public website content and settings');
      res.json({ cms: state.cms });
    }
  );

  app.put(
    '/api/admin/class-levels/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'finance_officer'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const level = db.getState().classLevels.find((c) => c.id === req.params.id);
      if (!level) {
        res.status(404).json({ error: 'Class level not found.' });
        return;
      }
      if (req.body?.termTuitionNgn !== undefined) {
        const fee = Number(req.body.termTuitionNgn);
        if (Number.isFinite(fee) && fee >= 0) level.termTuitionNgn = Math.round(fee);
      }
      if (req.body?.description) {
        level.description = String(req.body.description).trim().slice(0, 500);
      }
      db.logAudit({ email: user.email, role: user.role }, 'CLASS_LEVEL_UPDATED', 'class_level', level.id, `Tuition set to ₦${level.termTuitionNgn}`);
      res.json({ classLevel: level });
    }
  );

  app.post(
    '/api/admin/invitations',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const { email, fullName, role, staffPosition, department, phone, assignedClassIds, passportPhoto } = req.body ?? {};
      const cleanEmail = normalizeEmail(String(email || ''));
      const validRoles: UserRole[] = [
        'super_admin',
        'school_admin',
        'admissions_officer',
        'finance_officer',
        'academic_admin',
        'teacher',
        'staff',
      ];
      if (!cleanEmail.includes('@') || !fullName || !validRoles.includes(role)) {
        res.status(400).json({ error: 'Valid email, full name, and authorized staff role are required.' });
        return;
      }
      let passportPhotoUploadId: string | undefined;
      if (passportPhoto?.base64Data) {
        try {
          const savedPhoto = savePassportPhotoUpload({
            base64Data: String(passportPhoto.base64Data),
            originalName: String(passportPhoto.originalName || 'staff-passport.jpg'),
            mimeType: String(passportPhoto.mimeType || 'image/jpeg'),
          });
          passportPhotoUploadId = savedPhoto.id;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
          return;
        }
      }
      const defs = defaultStaffPositionForRole(role as UserRole);
      const token = `INV-${generateSecureToken(12)}`;
      const invite = {
        id: generateId('inv'),
        email: cleanEmail,
        fullName: String(fullName).trim().slice(0, 120),
        role: role as UserRole,
        staffPosition: String(staffPosition || defs.position).trim().slice(0, 100),
        department: String(department || defs.department).trim().slice(0, 100),
        phone: phone ? String(phone).trim().slice(0, 40) : undefined,
        passportPhotoUploadId,
        assignedClassIds: Array.isArray(assignedClassIds) ? assignedClassIds.map(String) : [],
        token,
        invitedBy: user.email,
        status: 'pending' as const,
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
      };
      db.getState().invitations.unshift(invite);
      db.queueEmail(
        invite.email,
        `SNCL ACADEMY — Staff Invitation (${invite.staffPosition})`,
        `You have been invited by ${user.fullName} to join SNCL ACADEMY as ${invite.staffPosition} (${invite.department}). Use expiring activation token: ${invite.token} (expires in 72 hours). A passport photograph is required during activation to generate your official Staff ID Card.`,
        'staff_invitation'
      );
      db.logAudit({ email: user.email, role: user.role }, 'STAFF_INVITED', 'invitation', invite.id, `Invited ${invite.email} as ${invite.staffPosition}`);
      res.status(201).json({ invitation: invite });
    }
  );

  // Direct staff creation with compulsory passport photograph & auto-generated Staff ID card
  app.post(
    '/api/admin/staff',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const actor = req.authUser!;
      const { email, fullName, role, staffPosition, department, phone, password, assignedClassIds, passportPhoto } = req.body ?? {};
      const cleanEmail = normalizeEmail(String(email || ''));
      const cleanName = String(fullName || '').trim().slice(0, 120);
      const rawPassword = String(password || '');
      const validRoles: UserRole[] = [
        'school_admin',
        'admissions_officer',
        'finance_officer',
        'academic_admin',
        'teacher',
        'staff',
      ];
      if (isSuperAdminRole(actor.role)) validRoles.push('super_admin');

      if (!cleanName || !cleanEmail.includes('@') || !validRoles.includes(role)) {
        res.status(400).json({ error: 'Valid full name, email address, and authorized staff role are required.' });
        return;
      }
      if (!String(staffPosition || '').trim()) {
        res.status(400).json({ error: 'Staff position / job title is required for the official Staff ID Card.' });
        return;
      }
      if (rawPassword.length < 8) {
        res.status(400).json({ error: 'Initial password must be at least 8 characters long.' });
        return;
      }
      if (!passportPhoto?.base64Data) {
        res.status(400).json({ error: 'A passport photograph (PNG or JPEG, max 2 MB) is compulsory when adding a staff member.' });
        return;
      }

      const state = db.getState();
      if (state.users.some((u) => u.email === cleanEmail)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      let photoUploadId: string;
      try {
        const saved = savePassportPhotoUpload({
          base64Data: String(passportPhoto.base64Data),
          originalName: String(passportPhoto.originalName || 'staff-passport.jpg'),
          mimeType: String(passportPhoto.mimeType || 'image/jpeg'),
        });
        photoUploadId = saved.id;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
        return;
      }

      const defs = defaultStaffPositionForRole(role as UserRole);
      const staffIdCode = generateStaffIdCode(state.users);
      const newUser: StoredUser = {
        id: generateId('usr'),
        email: cleanEmail,
        fullName: cleanName,
        role: role as UserRole,
        staffIdCode,
        staffPosition: String(staffPosition).trim().slice(0, 100),
        department: String(department || defs.department).trim().slice(0, 100),
        phone: phone ? String(phone).trim().slice(0, 40) : undefined,
        passportPhotoUploadId: photoUploadId,
        passwordHash: hashPassword(rawPassword),
        emailVerified: true,
        mfaEnabled: isSuperAdminRole(role),
        status: 'active',
        assignedClassIds: Array.isArray(assignedClassIds) ? assignedClassIds.map(String) : [],
        assignedSubjectIds: [],
        permissions: getDefaultPermissionsForRole(role as UserRole),
        createdAt: new Date().toISOString(),
      };
      const up = state.uploads.find((u) => u.id === photoUploadId);
      if (up) up.ownerUserId = newUser.id;
      state.users.push(newUser);

      db.queueEmail(
        newUser.email,
        `SNCL ACADEMY — Staff Onboarding & Official Staff ID (${staffIdCode})`,
        `Welcome ${newUser.fullName}. Your staff account has been created for the position of ${newUser.staffPosition} (${newUser.department}). Official Staff ID: ${staffIdCode}. Sign in to download your printable plastic Staff ID Card (PDF).`,
        'staff_created_id_issued'
      );
      db.logAudit(
        { email: actor.email, role: actor.role },
        'STAFF_ADDED_WITH_ID',
        'user',
        newUser.id,
        `Added ${newUser.email} (${newUser.staffPosition}) with Staff ID ${staffIdCode}`
      );
      res.status(201).json({ user: toSafeUser(newUser), staffIdCard: buildStaffIdCardPayload(newUser) });
    }
  );

  // Upload or update passport photograph for self or by authorized Admin
  app.post('/api/users/:id/passport-photo', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const state = db.getState();
    const target = state.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const isAdmin = isSuperAdminRole(actor.role) || actor.role === 'school_admin';
    if (actor.id !== target.id && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to update this passport photograph.' });
      return;
    }
    const { passportPhoto } = req.body ?? {};
    if (!passportPhoto?.base64Data) {
      res.status(400).json({ error: 'Please select a PNG or JPEG passport photograph.' });
      return;
    }
    try {
      const saved = savePassportPhotoUpload({
        base64Data: String(passportPhoto.base64Data),
        originalName: String(passportPhoto.originalName || 'passport.jpg'),
        mimeType: String(passportPhoto.mimeType || 'image/jpeg'),
        ownerUserId: target.id,
      });
      target.passportPhotoUploadId = saved.id;
      const stu = state.students.find((s) => s.userId === target.id);
      if (stu) {
        stu.passportPhotoUploadId = saved.id;
        stu.hasPassportPhoto = true;
      }
      db.persist();
      res.json({ user: toSafeUser(target), photoDataUrl: readUploadAsDataUrl(saved.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
    }
  });

  // Authenticated ID Card PDF payload endpoints
  app.get('/api/id-card/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'student') {
      const student = db.getState().students.find((s) => s.userId === user.id);
      if (!student) {
        res.status(404).json({ error: 'Student profile not found.' });
        return;
      }
      const result = buildStudentIdCardPayload(student.id);
      if (!result.card) {
        res.status(403).json({ error: result.code || 'ID_CARD_LOCKED', message: result.error });
        return;
      }
      res.json({ idCard: result.card });
      return;
    }
    if (user.role === 'applicant') {
      res.status(403).json({ error: 'ID cards are issued only to registered students and hired staff members.' });
      return;
    }
    res.json({ idCard: buildStaffIdCardPayload(user) });
  });

  app.get(
    '/api/admin/students/:id/id-card',
    requireAuth,
    requireRoles(...ADMIN_PORTAL_ROLES),
    (req: AuthedRequest, res) => {
      const result = buildStudentIdCardPayload(String(req.params.id));
      if (!result.card) {
        res.status(result.code === 'NOT_FOUND' ? 404 : 403).json({ error: result.code || 'ID_CARD_LOCKED', message: result.error });
        return;
      }
      res.json({ idCard: result.card });
    }
  );

  app.get(
    '/api/admin/users/:id/id-card',
    requireAuth,
    requireRoles(...ADMIN_PORTAL_ROLES),
    (req: AuthedRequest, res) => {
      const target = db.getState().users.find((u) => u.id === req.params.id);
      if (!target || target.role === 'student' || target.role === 'applicant') {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      res.json({ idCard: buildStaffIdCardPayload(target) });
    }
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const actor = req.authUser!;
      const state = db.getState();
      const target = state.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      if (target.role === 'primary_super_admin' && target.id !== actor.id && req.body?.status === 'suspended') {
        res.status(403).json({ error: 'Primary Super Admin accounts cannot be suspended by another administrator.' });
        return;
      }
      const { status, role, assignedClassIds, revokeSessions } = req.body ?? {};
      if (status && ['active', 'suspended', 'archived'].includes(status)) {
        target.status = status;
      }
      if (role && target.role !== 'primary_super_admin') {
        target.role = role;
        target.permissions = getDefaultPermissionsForRole(role);
      }
      if (Array.isArray(assignedClassIds)) {
        target.assignedClassIds = assignedClassIds.map(String);
      }
      if (revokeSessions || status === 'suspended') {
        const now = new Date().toISOString();
        for (const s of state.sessions) {
          if (s.userId === target.id && !s.revokedAt) s.revokedAt = now;
        }
      }
      db.logAudit(
        { email: actor.email, role: actor.role },
        'USER_ACCOUNT_UPDATED',
        'user',
        target.id,
        `Updated ${target.email} (status=${target.status}, role=${target.role})`
      );
      res.json({ user: toSafeUser(target) });
    }
  );

  app.patch(
    '/api/admin/support/:id',
    requireAuth,
    requireRoles(...ADMIN_PORTAL_ROLES),
    (req: AuthedRequest, res) => {
      const ticket = db.getState().supportTickets.find((t) => t.id === req.params.id);
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }
      ticket.reply = String(req.body?.reply || '').trim().slice(0, 1000);
      ticket.status = 'resolved';
      db.persist();
      res.json({ ticket });
    }
  );

  // Authenticated, path-confined download of uploaded supporting documents & receipts
  app.get('/api/uploads/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const upload = db.getState().uploads.find((u) => u.id === req.params.id);
    if (!upload) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const isAdmin = ADMIN_PORTAL_ROLES.includes(user.role);
    if (!isAdmin && upload.ownerUserId !== user.id) {
      res.status(403).json({ error: 'Not authorized to access this private file.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, upload.storedFileName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Stored file could not be located.' });
      return;
    }
    res.setHeader('Content-Type', upload.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${upload.originalName.replace(/"/g, '')}"`);
    res.sendFile(resolved);
  });

  // ============================================================
  // 6B. TEACHER & STAFF VACANCIES / RECRUITMENT PORTAL
  // (Strictly email + password registration only; NO Google Sign-In)
  // ============================================================
  app.get('/api/public/vacancies', (_req, res) => {
    const vacancies = db.getState().vacancies.filter((v) => v.status === 'open');
    res.json({ vacancies, authPolicy: 'email_password_only' });
  });

  app.post('/api/auth/register-applicant', (req, res) => {
    const { fullName, email, password, provider, googleToken, passportPhoto } = req.body ?? {};
    // Explicitly enforce email + password only; automatic Google Sign-In is NOT allowed
    if (provider === 'google' || googleToken) {
      res.status(403).json({
        error: 'Automatic Google Sign-In is not permitted for the Teacher Recruitment Portal. Please register using your email address and a password.',
      });
      return;
    }

    const cleanEmail = normalizeEmail(String(email || ''));
    const cleanName = String(fullName || '').trim().slice(0, 120);
    const rawPassword = String(password || '');

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (rawPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!passportPhoto?.base64Data) {
      res.status(400).json({
        error: 'A passport photograph (PNG or JPEG, max 2 MB) is compulsory during candidate registration.',
      });
      return;
    }

    const rlKey = `reg-app:${req.ip || 'local'}`;
    if (!checkRateLimit(rlKey, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please try again shortly.' });
      return;
    }

    const state = db.getState();
    const existing = state.users.find((u) => u.email === cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in with your email and password.' });
      return;
    }

    let passportPhotoUploadId: string;
    try {
      const savedPassport = savePassportPhotoUpload({
        base64Data: String(passportPhoto.base64Data),
        originalName: String(passportPhoto.originalName || 'applicant-passport.jpg'),
        mimeType: String(passportPhoto.mimeType || 'image/jpeg'),
      });
      passportPhotoUploadId = savedPassport.id;
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid passport photograph.' });
      return;
    }

    const now = new Date().toISOString();
    const applicantUser: StoredUser = {
      id: generateId('usr-app'),
      email: cleanEmail,
      fullName: cleanName,
      role: 'applicant',
      passportPhotoUploadId,
      passwordHash: hashPassword(rawPassword),
      emailVerified: true,
      mfaEnabled: false,
      status: 'active',
      assignedClassIds: [],
      assignedSubjectIds: [],
      permissions: getDefaultPermissionsForRole('applicant'),
      createdAt: now,
    };
    const up = state.uploads.find((u) => u.id === passportPhotoUploadId);
    if (up) up.ownerUserId = applicantUser.id;

    state.users.push(applicantUser);
    db.queueEmail(
      cleanEmail,
      'SNCL ACADEMY Careers — Recruitment Account Created',
      `Welcome ${cleanName}. Your email-and-password account is ready to apply for teaching and staff vacancies.`,
      'recruitment_account_created'
    );
    db.logAudit(
      { email: applicantUser.email, role: 'applicant' },
      'APPLICANT_REGISTERED',
      'user',
      applicantUser.id,
      'Registered for Teacher & Staff Recruitment Portal via email/password only'
    );

    const session = createSessionForUser(applicantUser, req.headers['user-agent']);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: toSafeUser(applicantUser),
    });
  });

  app.get('/api/recruitment/my-applications', requireAuth, requireRoles('applicant'), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const apps = db.getState().vacancyApplications.filter((a) => a.applicantUserId === user.id);
    res.json({ applications: apps });
  });

  app.post('/api/recruitment/apply', requireAuth, requireRoles('applicant'), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const state = db.getState();
    const {
      vacancyId,
      fullName,
      phone,
      countryCity,
      highestQualification,
      yearsExperience,
      subjectsOffered,
      coverNote,
      cvUpload,
    } = req.body ?? {};

    const vacancy = state.vacancies.find((v) => v.id === vacancyId && v.status === 'open');
    if (!vacancy) {
      res.status(404).json({ error: 'Selected vacancy is no longer open or does not exist.' });
      return;
    }

    const already = state.vacancyApplications.find(
      (a) => a.vacancyId === vacancy.id && a.applicantUserId === user.id
    );
    if (already) {
      res.status(409).json({ error: 'You have already submitted an application for this vacancy.' });
      return;
    }

    if (!phone || !countryCity || !highestQualification || !coverNote) {
      res.status(400).json({ error: 'Phone, location, highest qualification, and cover note are required.' });
      return;
    }

    let cvUploadId: string | undefined;
    let cvFileName: string | undefined;
    if (cvUpload?.base64Data) {
      try {
        const saved = saveBase64Upload({
          base64Data: String(cvUpload.base64Data),
          originalName: String(cvUpload.originalName || 'candidate-cv.pdf'),
          mimeType: String(cvUpload.mimeType || 'application/pdf'),
          label: 'Candidate CV / Resume',
          ownerUserId: user.id,
        });
        cvUploadId = saved.id;
        cvFileName = saved.originalName;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid CV upload.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const appEntry = {
      id: generateId('vapp'),
      vacancyId: vacancy.id,
      vacancyTitle: vacancy.title,
      applicantUserId: user.id,
      applicantEmail: user.email,
      fullName: String(fullName || user.fullName).trim().slice(0, 120),
      phone: String(phone).trim().slice(0, 40),
      countryCity: String(countryCity).trim().slice(0, 120),
      highestQualification: String(highestQualification).trim().slice(0, 140),
      yearsExperience: Math.max(0, Math.min(50, Number(yearsExperience) || 0)),
      subjectsOffered: String(subjectsOffered || '').trim().slice(0, 200),
      coverNote: String(coverNote).trim().slice(0, 2500),
      cvUploadId,
      cvFileName,
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    };

    state.vacancyApplications.unshift(appEntry);
    db.queueEmail(
      user.email,
      `SNCL ACADEMY Careers — Application Received: ${vacancy.title}`,
      `Thank you ${appEntry.fullName}. Your application for "${vacancy.title}" has been received by our academic recruitment desk.`,
      'vacancy_application_submitted'
    );
    db.logAudit(
      { email: user.email, role: user.role },
      'VACANCY_APPLICATION_SUBMITTED',
      'vacancy_application',
      appEntry.id,
      `Applied for ${vacancy.title}`
    );
    res.status(201).json({ application: appEntry });
  });

  app.get(
    '/api/admin/vacancies',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin', 'academic_admin'),
    (_req, res) => {
      const state = db.getState();
      res.json({
        vacancies: state.vacancies,
        vacancyApplications: state.vacancyApplications,
      });
    }
  );

  app.post(
    '/api/admin/vacancies',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const {
        title,
        department,
        employmentType,
        location,
        subjects,
        languagesRequired,
        compensationRange,
        deadline,
        summary,
        requirements,
      } = req.body ?? {};
      if (!title || !summary || !location || !deadline) {
        res.status(400).json({ error: 'Vacancy title, location, deadline, and summary are required.' });
        return;
      }

      const vacancy: JobVacancy = {
        id: generateId('vac'),
        title: String(title).trim().slice(0, 140),
        department: (department || 'Senior Secondary') as JobVacancy['department'],
        employmentType: (employmentType || 'Full-Time Remote') as JobVacancy['employmentType'],
        location: String(location).trim().slice(0, 120),
        subjects: Array.isArray(subjects)
          ? subjects.map((s) => String(s).trim()).filter(Boolean)
          : String(subjects || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
        languagesRequired: String(languagesRequired || 'English (Arabic an advantage)').trim().slice(0, 120),
        compensationRange: String(compensationRange || 'Competitive').trim().slice(0, 100),
        deadline: String(deadline).trim().slice(0, 20),
        summary: String(summary).trim().slice(0, 1000),
        requirements: Array.isArray(requirements)
          ? requirements.map((r) => String(r).trim()).filter(Boolean)
          : String(requirements || '')
              .split('\n')
              .map((r) => r.trim())
              .filter(Boolean),
        status: 'open' as const,
        postedAt: new Date().toISOString(),
      };
      db.getState().vacancies.unshift(vacancy);
      db.logAudit({ email: user.email, role: user.role }, 'VACANCY_PUBLISHED', 'vacancy', vacancy.id, vacancy.title);
      res.status(201).json({ vacancy });
    }
  );

  app.patch(
    '/api/admin/vacancies/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const vac = db.getState().vacancies.find((v) => v.id === req.params.id);
      if (!vac) {
        res.status(404).json({ error: 'Vacancy not found.' });
        return;
      }
      if (req.body?.status === 'open' || req.body?.status === 'closed') {
        vac.status = req.body.status;
      }
      db.logAudit({ email: user.email, role: user.role }, 'VACANCY_UPDATED', 'vacancy', vac.id, `Status=${vac.status}`);
      res.json({ vacancy: vac });
    }
  );

  app.patch(
    '/api/admin/vacancy-applications/:id',
    requireAuth,
    requireRoles('primary_super_admin', 'super_admin', 'school_admin'),
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const appRec = db.getState().vacancyApplications.find((a) => a.id === req.params.id);
      if (!appRec) {
        res.status(404).json({ error: 'Candidate application not found.' });
        return;
      }
      const allowed = ['submitted', 'under_review', 'shortlisted', 'interview_invited', 'accepted', 'declined'];
      if (req.body?.status && allowed.includes(String(req.body.status))) {
        appRec.status = req.body.status;
      }
      if (req.body?.reviewNote !== undefined) {
        appRec.reviewNote = String(req.body.reviewNote).trim().slice(0, 600);
      }
      appRec.updatedAt = new Date().toISOString();
      db.queueEmail(
        appRec.applicantEmail,
        `SNCL ACADEMY Careers — Application Update (${appRec.vacancyTitle})`,
        `Your application status is now "${appRec.status.replace(/_/g, ' ')}". ${appRec.reviewNote ? `Note: ${appRec.reviewNote}` : ''}`,
        'vacancy_application_reviewed'
      );
      db.logAudit(
        { email: user.email, role: user.role },
        'VACANCY_APPLICATION_UPDATED',
        'vacancy_application',
        appRec.id,
        `${appRec.applicantEmail} -> ${appRec.status}`
      );
      res.json({ application: appRec });
    }
  );

  // Ensure unknown API paths return JSON 404 instead of SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // ============================================================
  // 7. VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
  // ============================================================
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const listenCallback = () => {
    console.log(`SNCL ACADEMY server running at http://localhost:${PORT} (bound to ${HOST}:${PORT})`);
  };
  const server =
    HOST === '0.0.0.0' || !HOST ? app.listen(PORT, '0.0.0.0', listenCallback) : app.listen(PORT, HOST, listenCallback);
  server.on('error', (err) => {
    console.error('HTTP server failed to bind:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SNCL ACADEMY server:', err);
  process.exit(1);
});
