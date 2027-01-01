/**
 * Security test specification for SNCL ACADEMY Firestore rules.
 * Designed for execution with @firebase/rules-unit-testing against the Firestore Emulator.
 */

export interface RuleTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  actor: {
    authenticated: boolean;
    uid?: string;
    email?: string;
    emailVerified?: boolean;
  };
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TEST_CASES: RuleTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated study note create',
    collectionPath: '/users/u1/studyNotes/n1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: false },
    payload: { ownerId: 'u1', title: 'Math', content: 'Notes', status: 'active' },
  },
  {
    id: 2,
    name: 'Unverified bootstrap admin email spoof',
    collectionPath: '/admins/u1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    actor: {
      authenticated: true,
      uid: 'u1',
      email: 'aliyugentleahmed@gmail.com',
      emailVerified: false,
    },
  },
  {
    id: 3,
    name: 'Self-assigned admin escalation',
    collectionPath: '/admins/attacker',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: {
      authenticated: true,
      uid: 'attacker',
      email: 'attacker@example.com',
      emailVerified: true,
    },
    payload: { uid: 'attacker', role: 'super_admin' },
  },
  {
    id: 4,
    name: 'Identity spoofing via mismatched ownerId',
    collectionPath: '/users/u1/studyNotes/n2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: { ownerId: 'u2', title: 'Spoofed', content: 'Test', status: 'active' },
  },
  {
    id: 5,
    name: 'Cross-user private PII profile read',
    collectionPath: '/users/u1/private/profile',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u2', email: 'u2@example.com', emailVerified: true },
  },
  {
    id: 6,
    name: 'Cross-user study notes list scraping',
    collectionPath: '/users/u1/studyNotes',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u2', email: 'u2@example.com', emailVerified: true },
  },
  {
    id: 7,
    name: 'Shadow ghost field injection',
    collectionPath: '/users/u1/studyNotes/n3',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: {
      ownerId: 'u1',
      title: 'Note',
      content: 'Body',
      status: 'active',
      isAdmin: true,
    },
  },
  {
    id: 8,
    name: 'Document ID poisoning with invalid characters',
    collectionPath: '/users/u1/studyNotes/bad$id!name',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: { ownerId: 'u1', title: 'Note', content: 'Body', status: 'active' },
  },
  {
    id: 9,
    name: 'Value poisoning with oversized title and tags',
    collectionPath: '/users/u1/studyNotes/n4',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: { title: 'A'.repeat(5000), tags: Array.from({ length: 20 }, (_, i) => `t${i}`) },
  },
  {
    id: 10,
    name: 'Client-spoofed createdAt timestamp',
    collectionPath: '/users/u1/studyNotes/n5',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: { ownerId: 'u1', title: 'Note', content: 'Body', status: 'active', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 11,
    name: 'Terminal state bypass on archived study note',
    collectionPath: '/users/u1/studyNotes/archived1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'u1', email: 'u1@example.com', emailVerified: true },
    payload: { title: 'Tampered after archive' },
  },
  {
    id: 12,
    name: 'Unauthorized announcement creation by non-admin',
    collectionPath: '/announcements/a1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    actor: { authenticated: true, uid: 'student1', email: 'student@example.com', emailVerified: true },
    payload: { title: 'Fake Notice', body: 'Closed', audience: 'all', authorUid: 'student1', status: 'published' },
  },
];
