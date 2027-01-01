import React, { useCallback, useEffect, useState } from 'react';
import { Archive, BookMarked, LogOut, Plus, Trash2 } from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import {
  FIREBASE_LIMITS,
  archiveStudyNote,
  createStudyNote,
  deleteStudyNote,
  listMyStudyNotes,
  upsertUserPrivateProfile,
  type StudyNoteDoc,
} from '../lib/firebase';

export function CloudNotesPanel() {
  const { authReady, firebaseUser, signInWithGoogle, signOutFirebase } = useFirebase();
  const [notes, setNotes] = useState<StudyNoteDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const loadNotes = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setNotes([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const items = await listMyStudyNotes(firebaseUser.uid, 50);
      setNotes(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cloud notes.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setNotes([]);
      return;
    }
    const syncAndLoad = async () => {
      try {
        if (firebaseUser.email) {
          await upsertUserPrivateProfile(firebaseUser.uid, {
            displayName: firebaseUser.displayName || 'SNCL Learner',
            email: firebaseUser.email,
            preferredLocale: 'en',
          });
        }
      } catch {
        // Non-blocking profile sync; notes fetch still reports actionable errors
      }
      await loadNotes();
    };
    void syncAndLoad();
  }, [authReady, firebaseUser, loadNotes]);

  const handleGoogleConnect = async () => {
    setError('');
    setNotice('');
    try {
      await signInWithGoogle();
      setNotice('Connected to cloud sync.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud sign-in was cancelled or failed.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');
    setNotice('');
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) {
      setError('Please enter both a title and note content.');
      return;
    }
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, FIREBASE_LIMITS.MAX_TAGS);

    setSaving(true);
    try {
      await createStudyNote(firebaseUser.uid, {
        title: trimmedTitle,
        content: trimmedContent,
        subjectCode: subjectCode.trim() || undefined,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });
      setTitle('');
      setSubjectCode('');
      setContent('');
      setTagsInput('');
      setNotice('Study note saved to cloud.');
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save study note.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (noteId: string) => {
    if (!firebaseUser) return;
    setError('');
    try {
      await archiveStudyNote(firebaseUser.uid, noteId);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive note.');
    }
  };

  const handleDelete = async (noteId: string) => {
    if (!firebaseUser) return;
    setError('');
    try {
      await deleteStudyNote(firebaseUser.uid, noteId);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete note.');
    }
  };

  if (!authReady) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
        Loading cloud notes...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
            <BookMarked className="w-5 h-5" />
          </div>
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">Personal Cloud Study Notes</h2>
            <p className="text-sm text-slate-600">
              Sign in with Google to sync personal study notes and revision bookmarks across your phone, tablet, and computer.
            </p>
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
            )}
            <button
              type="button"
              onClick={handleGoogleConnect}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-950 text-white text-xs font-semibold hover:bg-blue-900 cursor-pointer"
            >
              Sign in with Google for Cloud Sync
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Personal Cloud Study Notes</h2>
          <p className="text-xs text-slate-500">
            Synced privately for {firebaseUser.email || firebaseUser.displayName || 'your account'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOutFirebase()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Disconnect Cloud Sync
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>
      )}

      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Note Title</label>
            <input
              type="text"
              required
              maxLength={FIREBASE_LIMITS.MAX_NOTE_TITLE_LENGTH}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Algebra Quadratic Formula Summary"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Code (optional)</label>
            <input
              type="text"
              maxLength={FIREBASE_LIMITS.MAX_SUBJECT_CODE_LENGTH}
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="e.g., SSS1-MTH"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Study Note</label>
          <textarea
            required
            rows={4}
            maxLength={FIREBASE_LIMITS.MAX_NOTE_CONTENT_LENGTH}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write key formulas, definitions, or revision reminders..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
          />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tags (comma-separated, up to 8)</label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="revision, math, week-3"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-950 text-white text-xs font-semibold hover:bg-blue-900 disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Note'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-500">
            Loading saved notes...
          </div>
        ) : notes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500 text-center">
            No cloud study notes saved yet. Add your first note above to keep it synced across devices.
          </div>
        ) : (
          notes.map((note) => (
            <article key={note.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{note.title}</h3>
                    {note.subjectCode && (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {note.subjectCode}
                      </span>
                    )}
                    {note.status === 'archived' && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Archived
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {note.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleArchive(note.id)}
                      title="Archive note"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(note.id)}
                    title="Delete note"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{note.content}</p>
              {note.tags && note.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {note.tags.map((tag) => (
                    <span key={tag} className="text-[11px] px-2 py-0.5 rounded bg-blue-50 text-blue-900">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
