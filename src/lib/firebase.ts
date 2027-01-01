import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Synchronized validation constants matching firebase-blueprint.json & firestore.rules
export const FIREBASE_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMAIL_PATTERN: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  MAX_ID_LENGTH: 128,
  MAX_DISPLAY_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 160,
  MAX_NOTE_TITLE_LENGTH: 140,
  MAX_SUBJECT_CODE_LENGTH: 40,
  MAX_NOTE_CONTENT_LENGTH: 4000,
  MAX_TAGS: 8,
  MAX_TAG_LENGTH: 32,
  MAX_ANNOUNCEMENT_TITLE_LENGTH: 160,
  MAX_ANNOUNCEMENT_BODY_LENGTH: 3000,
} as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}

export interface UserPrivateProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  preferredLocale: 'en' | 'ar' | 'fr';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudyNoteDoc {
  id: string;
  ownerId: string;
  title: string;
  subjectCode?: string;
  content: string;
  tags?: string[];
  status: 'active' | 'archived';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AcademyAnnouncementDoc {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'students' | 'parents' | 'staff';
  authorUid: string;
  status: 'published' | 'archived';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, FIREBASE_LIMITS.MAX_ID_LENGTH);
  if (!cleaned || !FIREBASE_LIMITS.ID_PATTERN.test(cleaned)) {
    throw new Error('Invalid document identifier.');
  }
  return cleaned;
}

export async function upsertUserPrivateProfile(
  uid: string,
  input: { displayName: string; email: string; preferredLocale: 'en' | 'ar' | 'fr' }
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const displayName = input.displayName.trim().slice(0, FIREBASE_LIMITS.MAX_DISPLAY_NAME_LENGTH);
  const email = input.email.trim().toLowerCase().slice(0, FIREBASE_LIMITS.MAX_EMAIL_LENGTH);
  if (!displayName || !FIREBASE_LIMITS.EMAIL_PATTERN.test(email)) {
    throw new Error('A valid display name and email address are required.');
  }
  const path = `users/${safeUid}/private/profile`;
  const ref = doc(db, 'users', safeUid, 'private', 'profile');
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        displayName,
        email,
        preferredLocale: input.preferredLocale,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        preferredLocale: input.preferredLocale,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listMyStudyNotes(uid: string, maxItems = 50): Promise<StudyNoteDoc[]> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/studyNotes`;
  try {
    const q = query(
      collection(db, 'users', safeUid, 'studyNotes'),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(Math.max(1, maxItems), 100))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyNoteDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudyNote(
  uid: string,
  input: { title: string; content: string; subjectCode?: string; tags?: string[] }
): Promise<string> {
  const safeUid = sanitizeId(uid);
  const title = input.title.trim().slice(0, FIREBASE_LIMITS.MAX_NOTE_TITLE_LENGTH);
  const content = input.content.trim().slice(0, FIREBASE_LIMITS.MAX_NOTE_CONTENT_LENGTH);
  if (!title || !content) {
    throw new Error('Title and note content are required.');
  }
  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${safeUid}/studyNotes/${noteId}`;

  const payload: Record<string, unknown> = {
    ownerId: safeUid,
    title,
    content,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.subjectCode?.trim()) {
    const safeCode = input.subjectCode
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, FIREBASE_LIMITS.MAX_SUBJECT_CODE_LENGTH);
    if (safeCode) {
      payload.subjectCode = safeCode;
    }
  }

  if (input.tags && input.tags.length > 0) {
    const cleanedTags = input.tags
      .map((t) => t.trim().slice(0, FIREBASE_LIMITS.MAX_TAG_LENGTH))
      .filter(Boolean)
      .slice(0, FIREBASE_LIMITS.MAX_TAGS);
    if (cleanedTags.length > 0) {
      payload.tags = cleanedTags;
    }
  }

  try {
    await setDoc(doc(db, 'users', safeUid, 'studyNotes', noteId), payload);
    return noteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function archiveStudyNote(uid: string, noteId: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeNoteId = sanitizeId(noteId);
  const path = `users/${safeUid}/studyNotes/${safeNoteId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'studyNotes', safeNoteId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyNote(uid: string, noteId: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeNoteId = sanitizeId(noteId);
  const path = `users/${safeUid}/studyNotes/${safeNoteId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'studyNotes', safeNoteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPublishedAnnouncements(maxItems = 20): Promise<AcademyAnnouncementDoc[]> {
  const path = 'announcements';
  try {
    const q = query(
      collection(db, 'announcements'),
      where('status', '==', 'published'),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(Math.max(1, maxItems), 50))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademyAnnouncementDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
