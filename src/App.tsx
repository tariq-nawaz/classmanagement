import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, signOutUser, testConnection } from './lib/firebase';
import {
  detectScheduleConflicts,
  ensureUserProfile,
  loadAllUsersForAdmin,
  loadWorkspaceData,
  seedPtutSampleData,
  subscribeAdminUsers,
  subscribeStaffWorkspace,
  subscribeUserAccess,
} from './services/cmsService';
import type {
  ActiveTab,
  AttendanceSession,
  ClassSession,
  Student,
  Subject,
  Teacher,
  UserProfile,
  UserWithEmail,
} from './types/cms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { StudentPortalView } from './components/StudentPortalView';
import { AccessRolesView } from './components/AccessRolesView';
import { OverviewView } from './components/OverviewView';
import { ScheduleView } from './components/ScheduleView';
import { AttendanceView } from './components/AttendanceView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { SubjectsView } from './components/SubjectsView';
import { ReportsCopilotView } from './components/ReportsCopilotView';

const STAFF_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'schedule', label: 'Schedule & Classes', icon: Calendar },
  { id: 'attendance', label: 'Attendance', icon: CheckSquare },
  { id: 'students', label: 'Students', icon: GraduationCap },
  { id: 'teachers', label: 'Faculty', icon: Users },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'reports', label: 'Reports & Copilot', icon: FileBarChart2 },
  { id: 'access', label: 'Access & Roles', icon: ShieldCheck, adminOnly: true },
];

function WorkspaceShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<ClassSession[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<UserWithEmail[]>([]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfileReadyUid(null);
        setProfile(null);
        setIsAdmin(false);
        setTeachers([]);
        setStudents([]);
        setSubjects([]);
        setClasses([]);
        setAttendanceSessions([]);
        setRegisteredUsers([]);
        setSyncError(null);
        setAuthReady(true);
        return;
      }

      setSyncError(null);
      try {
        const res = await ensureUserProfile(nextUser);
        setProfile(res.profile);
        setIsAdmin(res.isAdmin);
        setProfileReadyUid(nextUser.uid);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to initialize profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Live subscription to the current user's profile & admin grant so role promotions/demotions sync immediately without reload
  useEffect(() => {
    if (!authReady || !user || profileReadyUid !== user.uid) return;
    return subscribeUserAccess(
      user,
      (nextProfile) => {
        setProfile((prev) => {
          const next =
            !isAdmin && nextProfile.role === 'admin'
              ? { ...nextProfile, role: 'student' as const }
              : nextProfile;
          if (
            prev &&
            prev.role === next.role &&
            prev.displayName === next.displayName &&
            prev.rollNumber === next.rollNumber &&
            prev.linkedStudentId === next.linkedStudentId &&
            prev.department === next.department
          ) {
            return prev;
          }
          return next;
        });
      },
      (nextAdmin) => {
        setIsAdmin(nextAdmin);
      },
      (msg) => setSyncError(msg)
    );
  }, [authReady, user, profileReadyUid, isAdmin]);

  const isStaff = isAdmin || profile?.role === 'teacher';

  // Reset admin-only tab if user loses admin privileges
  useEffect(() => {
    if (!isAdmin && activeTab === 'access') {
      setActiveTab('overview');
    }
  }, [isAdmin, activeTab]);

  // Live subscription to staff workspace collections (auto-syncs all CRUD changes across sessions)
  useEffect(() => {
    if (!authReady || !user || !isStaff) {
      setTeachers([]);
      setStudents([]);
      setSubjects([]);
      setClasses([]);
      setAttendanceSessions([]);
      return;
    }

    setLoadingData(true);
    setSyncError(null);
    let firstLoaded = false;
    const markReady = () => {
      if (!firstLoaded) {
        firstLoaded = true;
        setLoadingData(false);
      }
    };

    const unsub = subscribeStaffWorkspace(user.uid, isAdmin, {
      onTeachers: (items) => {
        setTeachers(items);
        markReady();
      },
      onStudents: (items) => {
        setStudents(items);
        markReady();
      },
      onSubjects: (items) => {
        setSubjects(items);
        markReady();
      },
      onClasses: (items) => {
        setClasses(items);
        markReady();
      },
      onAttendance: (items) => {
        setAttendanceSessions(items);
        markReady();
      },
      onError: (msg) => {
        setSyncError(msg);
        setLoadingData(false);
      },
    });

    return unsub;
  }, [authReady, user, isStaff, isAdmin]);

  // Live subscription to registered users directory for Admins
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setRegisteredUsers([]);
      return;
    }

    return subscribeAdminUsers(
      (usersList) => setRegisteredUsers(usersList),
      (msg) => setSyncError(msg)
    );
  }, [authReady, user, isAdmin]);

  // Explicit manual refresh/re-sync button handler
  const refreshData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setSyncError(null);
    try {
      const profileRes = await ensureUserProfile(user);
      setProfile(profileRes.profile);
      setIsAdmin(profileRes.isAdmin);

      if (profileRes.isAdmin || profileRes.profile.role === 'teacher') {
        const data = await loadWorkspaceData(user.uid, profileRes.isAdmin);
        setTeachers(data.teachers);
        setStudents(data.students);
        setSubjects(data.subjects);
        setClasses(data.classes);
        setAttendanceSessions(data.attendanceSessions);

        if (profileRes.isAdmin) {
          const usersList = await loadAllUsersForAdmin();
          setRegisteredUsers(usersList);
        }
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sync workspace records.');
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  const handleSeedSampleData = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedPtutSampleData(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  const conflicts = useMemo(() => detectScheduleConflicts(classes), [classes]);
  const visibleNavItems = useMemo(
    () => STAFF_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin),
    [isAdmin]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (syncError && !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h1 className="font-display text-base font-semibold text-red-800">
            Account Initialization Error
          </h1>
          <p className="text-xs text-red-700 leading-relaxed break-words">{syncError}</p>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            Sign Out and Retry
          </button>
        </div>
      </div>
    );
  }

  // Non-staff users (Students) enter the dedicated live-synced Student Portal
  if (!isStaff && profile) {
    return (
      <StudentPortalView
        user={user}
        profile={profile}
        onProfileUpdated={setProfile}
      />
    );
  }

  const activeNav = visibleNavItems.find((item) => item.id === activeTab) || visibleNavItems[0];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0 no-print">
        <div className="px-5 py-5 border-b border-slate-200 flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
            <circle cx="18" cy="18" r="16" fill="#0f766e" />
            <circle cx="18" cy="18" r="12" fill="none" stroke="#ffffff" strokeWidth="1.5" />
            <path
              d="M11 19.5V14l7-3.5 7 3.5v5.5c0 3.2-3.1 5.6-7 6.5-3.9-.9-7-3.3-7-6.5Z"
              fill="#ffffff"
              fillOpacity="0.95"
            />
          </svg>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 truncate">
              PTUT Class Portal
            </div>
            <div className="text-xs text-slate-500 truncate">Software Engineering</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 truncate">
              {profile?.displayName || user.displayName || 'Faculty Member'}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {isAdmin ? 'Department Admin' : 'Instructor'} · {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 flex no-print">
          <aside className="w-72 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                PTUT Class Portal
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                      active
                        ? 'bg-teal-50 text-teal-900'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>PTUT Software Engineering</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{activeNav.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={refreshData}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Sync Dashboard
          </button>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {syncError && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs">
              {syncError}
            </div>
          )}

          {loadingData && teachers.length === 0 && students.length === 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((k) => (
                  <div
                    key={k}
                    className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  isAdmin={isAdmin}
                  registeredUsers={registeredUsers}
                  students={students}
                  teachers={teachers}
                  subjects={subjects}
                  classes={classes}
                  attendanceSessions={attendanceSessions}
                  conflicts={conflicts}
                  seeding={seeding}
                  onSeedSampleData={handleSeedSampleData}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleView
                  uid={user.uid}
                  isAdmin={isAdmin}
                  classes={classes}
                  subjects={subjects}
                  teachers={teachers}
                  students={students}
                  conflicts={conflicts}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'attendance' && (
                <AttendanceView
                  uid={user.uid}
                  isAdmin={isAdmin}
                  classes={classes}
                  students={students}
                  attendanceSessions={attendanceSessions}
                  onRefresh={refreshData}
                />
              )}

              {activeTab === 'students' && (
                <StudentsView uid={user.uid} students={students} onRefresh={refreshData} />
              )}

              {activeTab === 'teachers' && (
                <TeachersView uid={user.uid} teachers={teachers} onRefresh={refreshData} />
              )}

              {activeTab === 'subjects' && (
                <SubjectsView uid={user.uid} subjects={subjects} onRefresh={refreshData} />
              )}

              {activeTab === 'reports' && (
                <ReportsCopilotView
                  students={students}
                  teachers={teachers}
                  subjects={subjects}
                  classes={classes}
                  attendanceSessions={attendanceSessions}
                  conflicts={conflicts}
                />
              )}

              {activeTab === 'access' && isAdmin && (
                <AccessRolesView
                  adminUid={user.uid}
                  users={registeredUsers}
                  students={students}
                  teachers={teachers}
                  onRefreshWorkspace={refreshData}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
