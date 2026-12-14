import { useState } from 'react';
import { Calendar, CheckSquare, FileBarChart2, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

export function AuthGate() {
  const [portalMode, setPortalMode] = useState<'student' | 'staff'>(() => {
    const saved = localStorage.getItem('ptut_portal_mode');
    return saved === 'staff' ? 'staff' : 'student';
  });
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleModeChange = (mode: 'student' | 'staff') => {
    setPortalMode(mode);
    localStorage.setItem('ptut_portal_mode', mode);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    localStorage.setItem('ptut_portal_mode', portalMode);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setErrorMsg(message);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-4 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <svg
            viewBox="0 0 36 36"
            className="w-8 h-8 shrink-0"
            aria-hidden="true"
          >
            <circle cx="18" cy="18" r="16" fill="#0f766e" />
            <circle cx="18" cy="18" r="12" fill="none" stroke="#ffffff" strokeWidth="1.5" />
            <path
              d="M11 19.5V14l7-3.5 7 3.5v5.5c0 3.2-3.1 5.6-7 6.5-3.9-.9-7-3.3-7-6.5Z"
              fill="#ffffff"
              fillOpacity="0.95"
            />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            PTUT Class Management
          </span>
        </div>

        <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
          Punjab Tianjin University of Technology · Software Engineering Technology
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-teal-800">
              Project #102 · Academic Operations & AI Copilot
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
              Centralized class scheduling, attendance, and academic records for PTUT.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Built for students, faculty, and department administrators in Software Engineering Technology to view timetables, prevent schedule clashes, and track attendance in real time.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <Calendar className="w-4 h-4 text-teal-700" />
                  Conflict-Aware Scheduling
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Detect teacher and room time overlaps automatically across semester timetables.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <CheckSquare className="w-4 h-4 text-teal-700" />
                  Attendance & Student Portal
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Mark daily registers and let enrolled students track their schedules and attendance.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <Users className="w-4 h-4 text-teal-700" />
                  Role-Based Access Control
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Dedicated views for Students, Instructors, and Department Administrators.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <FileBarChart2 className="w-4 h-4 text-teal-700" />
                  Reports & Academic Copilot
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Exportable CSV summaries and Gemini-powered schedule and attendance analysis.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center">
            <div className="w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  University Portal Sign In
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Choose your portal view and sign in with your verified Google account.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleModeChange('student')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    portalMode === 'student'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  Student Portal
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('staff')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    portalMode === 'staff'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Faculty / Admin
                </button>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {portalMode === 'student'
                  ? 'New accounts sign in as Student accounts by default to view enrolled classes, timetables, and attendance.'
                  : 'Faculty and Admin dashboards open automatically once an administrator assigns your account role.'}
              </p>

              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-xs leading-relaxed">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {portalMode === 'student' ? (
                  <GraduationCap className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                )}
                {signingIn
                  ? 'Signing in...'
                  : portalMode === 'student'
                    ? 'Sign in as Student'
                    : 'Sign in as Faculty / Admin'}
              </button>

              <div className="border-t border-slate-200 pt-4 text-xs text-slate-500 space-y-1.5">
                <div className="flex justify-between">
                  <span>Course</span>
                  <span className="font-medium text-slate-700">Project 1 (Lab)</span>
                </div>
                <div className="flex justify-between">
                  <span>Supervisor</span>
                  <span className="font-medium text-slate-700">Dr. Zaigham Mushtaq</span>
                </div>
                <div className="flex justify-between">
                  <span>Default New Role</span>
                  <span className="font-medium text-slate-700">Student Account</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200 px-6 lg:px-10 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
        <span>Punjab Tianjin University of Technology · Department of Software Engineering Technology</span>
        <span>Class Management System</span>
      </footer>
    </div>
  );
}
