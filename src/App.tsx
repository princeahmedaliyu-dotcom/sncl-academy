import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api';
import type { ClassLevel, CmsContent, SafeUser } from './shared/types';
import { INITIAL_CMS_CONTENT, CLASS_LEVELS } from './shared/curriculumSeed';
import { PublicWebsite } from './components/PublicWebsite';
import { AuthPortalModal } from './components/AuthPortalModal';
import { StudentPortal } from './components/StudentPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { TeacherRecruitmentPortal } from './components/TeacherRecruitmentPortal';
import { AdminPortal } from './components/AdminPortal';

interface PublicBootstrapResponse {
  cms: CmsContent;
  classLevels: ClassLevel[];
  subjects: Array<{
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
  }>;
  stats: {
    totalLevels: number;
    totalSubjects: number;
    totalCurriculumItems: number;
    officesCount: number;
  };
}

export function App() {
  const [cms, setCms] = useState<CmsContent>(INITIAL_CMS_CONTENT);
  const [classLevels, setClassLevels] = useState<ClassLevel[]>(CLASS_LEVELS);
  const [subjects, setSubjects] = useState<PublicBootstrapResponse['subjects']>([]);
  const [stats, setStats] = useState({
    totalLevels: 15,
    totalSubjects: 96,
    totalCurriculumItems: 192,
    officesCount: 2,
  });
  const [currentUser, setCurrentUser] = useState<SafeUser | null>(null);
  const [careersOpen, setCareersOpen] = useState(false);
  const [authView, setAuthView] = useState<{
    open: boolean;
    tab: 'student' | 'staff' | 'super_admin' | 'activate';
    token?: string;
  }>({ open: false, tab: 'student' });

  const loadPublicBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<PublicBootstrapResponse>('/api/public/bootstrap', { auth: false });
      setCms(data.cms);
      setClassLevels(data.classLevels);
      setSubjects(data.subjects);
      setStats(data.stats);
    } catch {
      // Fallback already populated cleanly via initial state
    }
  }, []);

  useEffect(() => {
    loadPublicBootstrap();
  }, [loadPublicBootstrap]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setCurrentUser(null);
    setCareersOpen(false);
    setAuthView({ open: false, tab: 'student' });
    loadPublicBootstrap();
  };

  if (currentUser?.role === 'applicant' || (careersOpen && !currentUser)) {
    return (
      <TeacherRecruitmentPortal
        cms={cms}
        currentUser={currentUser}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          if (user.role === 'applicant') {
            setCareersOpen(true);
          } else {
            setCareersOpen(false);
          }
          setAuthView({ open: false, tab: 'student' });
        }}
        onLogout={handleLogout}
        onBack={() => setCareersOpen(false)}
      />
    );
  }

  if (currentUser) {
    if (currentUser.role === 'student') {
      return <StudentPortal user={currentUser} cms={cms} onLogout={handleLogout} />;
    }
    if (currentUser.role === 'teacher') {
      return <TeacherPortal user={currentUser} cms={cms} onLogout={handleLogout} />;
    }
    return (
      <AdminPortal
        user={currentUser}
        onCmsUpdated={(updated) => {
          setCms(updated);
          loadPublicBootstrap();
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (authView.open) {
    return (
      <AuthPortalModal
        initialTab={authView.tab}
        prefillToken={authView.token}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setCareersOpen(user.role === 'applicant');
          setAuthView({ open: false, tab: 'student' });
        }}
        onOpenCareers={() => {
          setAuthView({ open: false, tab: 'student' });
          setCareersOpen(true);
        }}
        onBack={() => setAuthView({ open: false, tab: 'student' })}
      />
    );
  }

  return (
    <PublicWebsite
      cms={cms}
      classLevels={classLevels}
      subjects={subjects}
      stats={stats}
      onOpenAuth={(tab, token) => setAuthView({ open: true, tab, token })}
      onOpenCareers={() => setCareersOpen(true)}
    />
  );
}

export default App;
