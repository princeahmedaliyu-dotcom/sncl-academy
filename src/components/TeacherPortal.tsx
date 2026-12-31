import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  IdCard,
  LogOut,
  Megaphone,
  Users,
  Video,
} from 'lucide-react';
import { apiRequest, formatDateShort, formatDateTime, humanizeStatus } from '../lib/api';
import type {
  AcademicResult,
  Assessment,
  ClassAnnouncement,
  ClassLevel,
  CmsContent,
  CurriculumResource,
  IdCardPayload,
  LiveLesson,
  SafeUser,
  Subject,
  Submission,
} from '../shared/types';
import { IdCardModal } from './IdCardModal';

interface TeacherPortalProps {
  user: SafeUser;
  cms: CmsContent;
  onLogout: () => void;
}

interface TeacherWorkspaceData {
  classLevels: ClassLevel[];
  subjects: Subject[];
  students: Array<{
    id: string;
    studentIdCode: string;
    fullName: string;
    classLevelId: string;
    learningAccessEnabled: boolean;
    completedCount: number;
  }>;
  resources: CurriculumResource[];
  liveLessons: LiveLesson[];
  assessments: Assessment[];
  submissions: Submission[];
  announcements: ClassAnnouncement[];
  results: AcademicResult[];
  currentSession: string;
  currentTerm: string;
}

type TeacherTab = 'classes' | 'lessons' | 'resources' | 'assessments' | 'grades';

export const TeacherPortal: React.FC<TeacherPortalProps> = ({ user, cms, onLogout }) => {
  const [tab, setTab] = useState<TeacherTab>('classes');
  const [data, setData] = useState<TeacherWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [idCard, setIdCard] = useState<IdCardPayload | null>(null);
  const [loadingIdCard, setLoadingIdCard] = useState(false);

  const handleOpenMyStaffId = async () => {
    setError('');
    setNotice('');
    setLoadingIdCard(true);
    try {
      const res = await apiRequest<{ idCard: IdCardPayload }>('/api/id-card/me');
      setIdCard(res.idCard);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Staff ID Card.');
    } finally {
      setLoadingIdCard(false);
    }
  };

  // Form states
  const [lessonForm, setLessonForm] = useState({
    classLevelId: '',
    subjectId: '',
    title: '',
    scheduledStart: '2027-01-08T09:00',
    durationMinutes: '45',
    meetingLink: 'https://meet.google.com/',
    description: '',
  });
  const [resourceForm, setResourceForm] = useState({
    classLevelId: '',
    subjectId: '',
    term: 'First Term',
    weekNumber: '3',
    title: '',
    resourceType: 'lesson_note',
    content: '',
    sourceAttribution: 'SNCL ACADEMY Original Curriculum Material',
  });
  const [annForm, setAnnForm] = useState({ classLevelId: '', title: '', body: '' });
  const [asmForm, setAsmForm] = useState({
    classLevelId: '',
    subjectId: '',
    title: '',
    assessmentType: 'assignment',
    instructions: '',
    dueDate: '2027-01-20',
    maxScore: '20',
    weightPercent: '15',
  });
  const [gradeInputs, setGradeInputs] = useState<Record<string, { score: string; feedback: string }>>({});
  const [resultForm, setResultForm] = useState({
    studentId: '',
    subjectId: '',
    caScore: '32',
    examScore: '50',
    teacherComment: '',
  });

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<TeacherWorkspaceData>('/api/teacher/workspace');
      setData(res);
      if (res.classLevels.length > 0) {
        const firstClass = res.classLevels[0].id;
        const firstSub = res.subjects.find((s) => s.classLevelId === firstClass)?.id || res.subjects[0]?.id || '';
        setLessonForm((p) => (p.classLevelId ? p : { ...p, classLevelId: firstClass, subjectId: firstSub }));
        setResourceForm((p) => (p.classLevelId ? p : { ...p, classLevelId: firstClass, subjectId: firstSub }));
        setAnnForm((p) => (p.classLevelId ? p : { ...p, classLevelId: firstClass }));
        setAsmForm((p) => (p.classLevelId ? p : { ...p, classLevelId: firstClass, subjectId: firstSub }));
        if (res.students.length > 0) {
          setResultForm((p) => (p.studentId ? p : { ...p, studentId: res.students[0].id, subjectId: firstSub }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teacher workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleScheduleLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/teacher/lessons', {
        method: 'POST',
        body: {
          ...lessonForm,
          durationMinutes: Number(lessonForm.durationMinutes),
        },
      });
      setNotice('Google Meet live lesson scheduled for your assigned class.');
      setLessonForm((p) => ({ ...p, title: '', description: '' }));
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not schedule lesson.');
    }
  };

  const handleMarkAttendance = async (lessonId: string, studentId: string, present: boolean) => {
    try {
      await apiRequest(`/api/teacher/lessons/${lessonId}/attendance`, {
        method: 'PATCH',
        body: { studentId, present },
      });
      setNotice('Attendance updated.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark attendance.');
    }
  };

  const handlePublishResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/teacher/resources', {
        method: 'POST',
        body: { ...resourceForm, weekNumber: Number(resourceForm.weekNumber) },
      });
      setNotice('Learning material published to enrolled eligible students.');
      setResourceForm((p) => ({ ...p, title: '', content: '' }));
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish resource.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/teacher/announcements', { method: 'POST', body: annForm });
      setNotice('Class announcement published.');
      setAnnForm((p) => ({ ...p, title: '', body: '' }));
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post announcement.');
    }
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/teacher/assessments', {
        method: 'POST',
        body: {
          ...asmForm,
          maxScore: Number(asmForm.maxScore),
          weightPercent: Number(asmForm.weightPercent),
        },
      });
      setNotice('Assessment published to class.');
      setAsmForm((p) => ({ ...p, title: '', instructions: '' }));
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create assessment.');
    }
  };

  const handleGradeSubmission = async (subId: string) => {
    const entry = gradeInputs[subId];
    if (!entry) return;
    try {
      await apiRequest(`/api/teacher/submissions/${subId}/grade`, {
        method: 'POST',
        body: { score: Number(entry.score), feedback: entry.feedback },
      });
      setNotice('Submission graded and released to student.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not grade submission.');
    }
  };

  const handleSaveTermResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/teacher/results', {
        method: 'POST',
        body: {
          ...resultForm,
          caScore: Number(resultForm.caScore),
          examScore: Number(resultForm.examScore),
        },
      });
      setNotice('Continuous assessment and examination scores saved for academic review.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save result.');
    }
  };

  const subjectsFor = (classId: string) => data?.subjects.filter((s) => s.classLevelId === classId) || [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src="/assets/aistudio/SNCL_ACADEMY_LOGO_bc6aded6.png"
            alt="SNCL ACADEMY Logo"
            className="w-9 h-9 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-blue-950 truncate">{cms.schoolName}</div>
            <div className="text-[11px] text-slate-500">Teacher &amp; Facilitator Portal</div>
          </div>
        </div>
        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {(
            [
              { id: 'classes', label: 'Assigned Classes', icon: <Users className="w-4 h-4" /> },
              { id: 'lessons', label: 'Google Meet Lessons', icon: <Video className="w-4 h-4" /> },
              { id: 'resources', label: 'Materials & Notices', icon: <BookOpen className="w-4 h-4" /> },
              { id: 'assessments', label: 'Assignments & Marking', icon: <ClipboardList className="w-4 h-4" /> },
              { id: 'grades', label: 'Term Results & Reports', icon: <Award className="w-4 h-4" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError('');
                setNotice('');
              }}
              className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-blue-50 text-blue-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
        <div className="hidden lg:block mt-auto p-4 border-t border-slate-200 text-xs space-y-2">
          <div className="font-semibold text-slate-900 truncate">{user.fullName}</div>
          {user.staffIdCode && (
            <div className="font-mono text-[11px] font-bold text-blue-900 tabular-nums">{user.staffIdCode}</div>
          )}
          {user.staffPosition && (
            <div className="text-[11px] text-purple-900 font-medium truncate">{user.staffPosition}</div>
          )}
          <div className="text-[11px] text-slate-500">
            Scoped to {user.assignedClassIds.join(', ') || 'Assigned Classes'}
          </div>
          <button
            type="button"
            disabled={loadingIdCard}
            onClick={handleOpenMyStaffId}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-white bg-[#0F2557] hover:bg-blue-950 disabled:opacity-60 rounded-lg cursor-pointer mt-1"
          >
            <IdCard className="w-3.5 h-3.5" />
            {loadingIdCard ? 'Loading ID...' : 'My Staff ID Card (PDF)'}
          </button>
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

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Teacher Portal / <span className="font-semibold text-slate-900">{user.fullName}</span>
            {data && ` · ${data.currentSession} (${data.currentTerm})`}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={loadingIdCard}
              onClick={handleOpenMyStaffId}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2557] rounded-lg cursor-pointer"
            >
              <IdCard className="w-3.5 h-3.5" />
              ID Card
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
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

          {loading || !data ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading assigned classes...
            </div>
          ) : (
            <>
              {/* ASSIGNED CLASSES & ROSTER */}
              {tab === 'classes' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Assigned Classes</div>
                      <div className="font-mono text-2xl font-bold text-blue-950 mt-1 tabular-nums">
                        {data.classLevels.length}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {data.classLevels.map((c) => c.code).join(', ')}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Assigned Subjects</div>
                      <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                        {data.subjects.length}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">Students in Assigned Classes</div>
                      <div className="font-mono text-2xl font-bold text-purple-900 mt-1 tabular-nums">
                        {data.students.length}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Authorized Class Roster</h2>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold">Student ID</th>
                            <th className="py-2.5 px-3 font-semibold">Full Name</th>
                            <th className="py-2.5 px-3 font-semibold">Class</th>
                            <th className="py-2.5 px-3 font-semibold">Learning Eligibility</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Completed Units</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.students.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2.5 px-3 font-mono">{s.studentIdCode}</td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">{s.fullName}</td>
                              <td className="py-2.5 px-3">{s.classLevelId}</td>
                              <td className="py-2.5 px-3">
                                {s.learningAccessEnabled ? (
                                  <span className="text-emerald-700 font-medium">Active (Tuition Verified)</span>
                                ) : (
                                  <span className="text-amber-700 font-medium">Restricted (Pending Tuition)</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.completedCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* GOOGLE MEET LIVE LESSONS & ATTENDANCE */}
              {tab === 'lessons' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Schedule Google Meet Live Lesson</h2>
                    <form onSubmit={handleScheduleLesson} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Class</label>
                          <select
                            value={lessonForm.classLevelId}
                            onChange={(e) => {
                              const cid = e.target.value;
                              const firstSub = subjectsFor(cid)[0]?.id || '';
                              setLessonForm({ ...lessonForm, classLevelId: cid, subjectId: firstSub });
                            }}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            {data.classLevels.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.code}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Subject</label>
                          <select
                            value={lessonForm.subjectId}
                            onChange={(e) => setLessonForm({ ...lessonForm, subjectId: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            {subjectsFor(lessonForm.classLevelId).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Lesson Title *</label>
                        <input
                          type="text"
                          required
                          value={lessonForm.title}
                          onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                          placeholder="e.g., Simultaneous Equations Revision"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Date &amp; Time *</label>
                          <input
                            type="datetime-local"
                            required
                            value={lessonForm.scheduledStart}
                            onChange={(e) => setLessonForm({ ...lessonForm, scheduledStart: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Duration (min)</label>
                          <input
                            type="number"
                            min={15}
                            max={180}
                            value={lessonForm.durationMinutes}
                            onChange={(e) => setLessonForm({ ...lessonForm, durationMinutes: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Google Meet URL *</label>
                        <input
                          type="url"
                          required
                          value={lessonForm.meetingLink}
                          onChange={(e) => setLessonForm({ ...lessonForm, meetingLink: e.target.value })}
                          placeholder="https://meet.google.com/abc-defg-hij"
                          className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Lesson Summary</label>
                        <textarea
                          rows={2}
                          value={lessonForm.description}
                          onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Publish Live Lesson
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Scheduled Sessions &amp; Attendance</h2>
                    <div className="divide-y divide-slate-200">
                      {data.liveLessons.map((lesson) => {
                        const classStudents = data.students.filter((s) => s.classLevelId === lesson.classLevelId);
                        return (
                          <div key={lesson.id} className="py-4 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="text-xs text-slate-500">
                                  {lesson.classLevelId} · {lesson.subjectTitle} ·{' '}
                                  <span className="font-mono">{formatDateTime(lesson.scheduledStart)}</span>
                                </div>
                                <div className="text-sm font-bold text-slate-900">{lesson.title}</div>
                              </div>
                              <a
                                href={lesson.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline"
                              >
                                Launch Meet <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                            {classStudents.length > 0 && (
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                  <CheckSquare className="w-3.5 h-3.5 text-blue-800" />
                                  Attendance Register
                                </div>
                                {classStudents.map((stu) => {
                                  const rec = lesson.attendance.find((a) => a.studentId === stu.id);
                                  return (
                                    <div key={stu.id} className="flex items-center justify-between gap-2">
                                      <span>
                                        {stu.fullName} <span className="font-mono text-slate-400">({stu.studentIdCode})</span>
                                      </span>
                                      <div className="flex gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleMarkAttendance(lesson.id, stu.id, true)}
                                          className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                            rec?.present
                                              ? 'bg-emerald-700 text-white'
                                              : 'bg-white border border-slate-300 text-slate-700'
                                          }`}
                                        >
                                          Present
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleMarkAttendance(lesson.id, stu.id, false)}
                                          className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                            rec && !rec.present
                                              ? 'bg-red-700 text-white'
                                              : 'bg-white border border-slate-300 text-slate-700'
                                          }`}
                                        >
                                          Absent
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* MATERIALS & ANNOUNCEMENTS */}
              {tab === 'resources' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Publish Curriculum Lesson Note / Resource</h2>
                    <form onSubmit={handlePublishResource} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <select
                          value={resourceForm.classLevelId}
                          onChange={(e) => {
                            const cid = e.target.value;
                            setResourceForm({
                              ...resourceForm,
                              classLevelId: cid,
                              subjectId: subjectsFor(cid)[0]?.id || '',
                            });
                          }}
                          className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {data.classLevels.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={resourceForm.subjectId}
                          onChange={(e) => setResourceForm({ ...resourceForm, subjectId: e.target.value })}
                          className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white col-span-2"
                        >
                          {subjectsFor(resourceForm.classLevelId).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={14}
                          value={resourceForm.weekNumber}
                          onChange={(e) => setResourceForm({ ...resourceForm, weekNumber: e.target.value })}
                          placeholder="Week"
                          className="px-2.5 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={resourceForm.title}
                          onChange={(e) => setResourceForm({ ...resourceForm, title: e.target.value })}
                          placeholder="Lesson Title"
                          className="px-3 py-2 border border-slate-300 rounded-lg"
                        />
                        <select
                          value={resourceForm.resourceType}
                          onChange={(e) => setResourceForm({ ...resourceForm, resourceType: e.target.value })}
                          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="lesson_note">Lesson Note</option>
                          <option value="practice_exercise">Practice Exercise</option>
                          <option value="revision_guide">Revision Material</option>
                          <option value="teacher_resource">Teacher Resource</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={resourceForm.sourceAttribution}
                        onChange={(e) => setResourceForm({ ...resourceForm, sourceAttribution: e.target.value })}
                        placeholder="Curriculum source & version"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={6}
                        required
                        value={resourceForm.content}
                        onChange={(e) => setResourceForm({ ...resourceForm, content: e.target.value })}
                        placeholder="Enter structured lesson objectives, explanation, worked examples, and practice exercises..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Publish Resource
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-purple-800" />
                      Post Class Announcement
                    </h2>
                    <form onSubmit={handlePublishAnnouncement} className="space-y-3 text-xs">
                      <select
                        value={annForm.classLevelId}
                        onChange={(e) => setAnnForm({ ...annForm, classLevelId: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {data.classLevels.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        value={annForm.title}
                        onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                        placeholder="Announcement headline"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={3}
                        required
                        value={annForm.body}
                        onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
                        placeholder="Announcement details for enrolled students..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg cursor-pointer"
                      >
                        Publish to Class
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* ASSIGNMENTS & MANUAL GRADING */}
              {tab === 'assessments' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Create Assignment or Assessment</h2>
                    <form onSubmit={handleCreateAssessment} className="space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <select
                          value={asmForm.classLevelId}
                          onChange={(e) => {
                            const cid = e.target.value;
                            setAsmForm({ ...asmForm, classLevelId: cid, subjectId: subjectsFor(cid)[0]?.id || '' });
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
                          value={asmForm.subjectId}
                          onChange={(e) => setAsmForm({ ...asmForm, subjectId: e.target.value })}
                          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {subjectsFor(asmForm.classLevelId).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        value={asmForm.title}
                        onChange={(e) => setAsmForm({ ...asmForm, title: e.target.value })}
                        placeholder="Assessment Title"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={asmForm.assessmentType}
                          onChange={(e) => setAsmForm({ ...asmForm, assessmentType: e.target.value })}
                          className="px-2 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="assignment">Assignment</option>
                          <option value="continuous_assessment">CA Test</option>
                          <option value="examination">Exam</option>
                        </select>
                        <input
                          type="number"
                          value={asmForm.maxScore}
                          onChange={(e) => setAsmForm({ ...asmForm, maxScore: e.target.value })}
                          placeholder="Max Marks"
                          className="px-2 py-2 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="date"
                          value={asmForm.dueDate}
                          onChange={(e) => setAsmForm({ ...asmForm, dueDate: e.target.value })}
                          className="px-2 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <textarea
                        rows={4}
                        required
                        value={asmForm.instructions}
                        onChange={(e) => setAsmForm({ ...asmForm, instructions: e.target.value })}
                        placeholder="Detailed instructions and marking rubric..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Publish Assessment
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Student Submissions Queue</h2>
                    {data.submissions.length === 0 ? (
                      <p className="text-xs text-slate-500">No student submissions awaiting marking yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {data.submissions.map((sub) => {
                          const asm = data.assessments.find((a) => a.id === sub.assessmentId);
                          const draft = gradeInputs[sub.id] || {
                            score: sub.score !== null ? String(sub.score) : '',
                            feedback: sub.feedback || '',
                          };
                          return (
                            <div key={sub.id} className="py-4 space-y-2 text-xs">
                              <div className="flex justify-between gap-2">
                                <span className="font-bold text-slate-900">
                                  {sub.studentName} ({sub.studentIdCode})
                                </span>
                                <span className="text-slate-500">
                                  {asm?.title} · {humanizeStatus(sub.status)}
                                </span>
                              </div>
                              {sub.responseText && (
                                <p className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-pre-line">
                                  {sub.responseText}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={asm?.maxScore || 100}
                                  value={draft.score}
                                  onChange={(e) =>
                                    setGradeInputs({ ...gradeInputs, [sub.id]: { ...draft, score: e.target.value } })
                                  }
                                  placeholder={`Score / ${asm?.maxScore || 20}`}
                                  className="w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                                />
                                <input
                                  type="text"
                                  value={draft.feedback}
                                  onChange={(e) =>
                                    setGradeInputs({ ...gradeInputs, [sub.id]: { ...draft, feedback: e.target.value } })
                                  }
                                  placeholder="Constructive teacher feedback"
                                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleGradeSubmission(sub.id)}
                                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-purple-800 hover:bg-purple-900 rounded-lg cursor-pointer"
                                >
                                  Save Grade
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TERM RESULTS & REPORT SUBMISSIONS */}
              {tab === 'grades' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Record Term CA &amp; Exam Result</h2>
                    <form onSubmit={handleSaveTermResult} className="space-y-3 text-xs">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Student</label>
                        <select
                          value={resultForm.studentId}
                          onChange={(e) => {
                            const stu = data.students.find((s) => s.id === e.target.value);
                            const sub = stu ? subjectsFor(stu.classLevelId)[0]?.id || '' : '';
                            setResultForm({ ...resultForm, studentId: e.target.value, subjectId: sub });
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {data.students.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName} ({s.classLevelId})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Subject</label>
                        <select
                          value={resultForm.subjectId}
                          onChange={(e) => setResultForm({ ...resultForm, subjectId: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {subjectsFor(
                            data.students.find((s) => s.id === resultForm.studentId)?.classLevelId || ''
                          ).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">CA Score (max 40)</label>
                          <input
                            type="number"
                            min={0}
                            max={40}
                            value={resultForm.caScore}
                            onChange={(e) => setResultForm({ ...resultForm, caScore: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Exam Score (max 60)</label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={resultForm.examScore}
                            onChange={(e) => setResultForm({ ...resultForm, examScore: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Teacher Comment</label>
                        <input
                          type="text"
                          value={resultForm.teacherComment}
                          onChange={(e) => setResultForm({ ...resultForm, teacherComment: e.target.value })}
                          placeholder="Academic progress remark"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Submit Result for Approval
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-950">Recorded Class Grades</h2>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">Student</th>
                            <th className="py-2.5 px-3">Subject</th>
                            <th className="py-2.5 px-3 text-right">Total</th>
                            <th className="py-2.5 px-3">Grade</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Updated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.results.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-3 font-medium text-slate-900">{r.studentName}</td>
                              <td className="py-2.5 px-3">{r.subjectTitle}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{r.totalScore}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-purple-900">{r.grade}</td>
                              <td className="py-2.5 px-3">{humanizeStatus(r.status)}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-500">{formatDateShort(r.updatedAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <IdCardModal
        card={idCard}
        userIdForPhotoUpload={user.id}
        canUploadPhoto={true}
        onPhotoUpdated={() => {
          loadWorkspace();
        }}
        onClose={() => setIdCard(null)}
      />
    </div>
  );
};
