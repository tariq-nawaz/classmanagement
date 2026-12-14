import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  GraduationCap,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { signOutUser } from '../lib/firebase';
import { sanitizeCode } from '../lib/validation';
import {
  ensureUserProfile,
  getStudentPrivateContact,
  loadStudentPortalData,
  subscribeStudentPortalData,
  updateSelfStudentInfo,
} from '../services/cmsService';
import {
  DAYS_OF_WEEK,
  type Student,
  type StudentAttendanceView,
  type StudentEnrollmentView,
  type StudentPrivate,
  type UserProfile,
} from '../types/cms';

interface StudentPortalViewProps {
  user: User;
  profile: UserProfile;
  onProfileUpdated: (next: UserProfile) => void;
}

export function StudentPortalView({
  user,
  profile,
  onProfileUpdated,
}: StudentPortalViewProps) {
  const [loading, setLoading] = useState(true);
  const [linkedStudent, setLinkedStudent] = useState<Student | null>(null);
  const [studentContact, setStudentContact] = useState<StudentPrivate | null>(null);
  const [enrollments, setEnrollments] = useState<StudentEnrollmentView[]>([]);
  const [attendance, setAttendance] = useState<StudentAttendanceView[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [rollNumber, setRollNumber] = useState(profile.rollNumber || '');
  const [department, setDepartment] = useState(
    profile.department || 'Software Engineering Technology'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Sync local form fields whenever live profile snapshot updates from Firestore
  useEffect(() => {
    setDisplayName(profile.displayName || '');
    setRollNumber(profile.rollNumber || '');
    setDepartment(profile.department || 'Software Engineering Technology');
  }, [profile.displayName, profile.rollNumber, profile.department]);

  // Live Firestore subscriptions for student record, enrolled classes, and attendance marks
  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 3) {
        setLoading(false);
      }
    };

    const unsub = subscribeStudentPortalData(user.uid, {
      onStudent: (stu) => {
        setLinkedStudent(stu);
        markReady();
      },
      onEnrollments: (items) => {
        setEnrollments(items);
        markReady();
      },
      onAttendance: (items) => {
        setAttendance(items);
        markReady();
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setLoading(false);
      },
    });

    return unsub;
  }, [user.uid]);

  // Fetch private institutional contact when linked to a student roster record
  useEffect(() => {
    let active = true;
    if (!linkedStudent) {
      setStudentContact(null);
      return;
    }
    getStudentPrivateContact(linkedStudent.id)
      .then((contact) => {
        if (active) setStudentContact(contact);
      })
      .catch(() => {
        if (active) setStudentContact(null);
      });
    return () => {
      active = false;
    };
  }, [linkedStudent]);

  // Manual sync/reload action re-checks user role/profile and refreshes portal snapshots
  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [profileRes, data] = await Promise.all([
        ensureUserProfile(user),
        loadStudentPortalData(user.uid),
      ]);
      onProfileUpdated(profileRes.profile);
      setLinkedStudent(data.linkedStudent);
      setEnrollments(data.enrollments);
      setAttendance(data.attendance);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sync student records.');
    } finally {
      setLoading(false);
    }
  }, [user, onProfileUpdated]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await updateSelfStudentInfo(user.uid, {
        displayName,
        rollNumber,
        department,
      });
      onProfileUpdated({
        ...profile,
        displayName: displayName.trim(),
        rollNumber: rollNumber ? sanitizeCode(rollNumber, 32) : '',
        department: department.trim(),
      });
      setSavedNotice(
        'Student details saved. Once linked by your administrator, your enrolled classes and attendance appear here automatically.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save student details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const attendanceStats = useMemo(() => {
    const total = attendance.length;
    const present = attendance.filter((a) => a.status === 'present').length;
    const late = attendance.filter((a) => a.status === 'late').length;
    const absent = attendance.filter((a) => a.status === 'absent').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : null;
    return { total, present, late, absent, rate };
  }, [attendance]);

  const sortedEnrollments = useMemo(() => {
    const dayIdx = new Map(DAYS_OF_WEEK.map((d, i) => [d, i]));
    return [...enrollments].sort((a, b) => {
      const da = dayIdx.get(a.dayOfWeek) ?? 99;
      const db = dayIdx.get(b.dayOfWeek) ?? 99;
      if (da !== db) return da - db;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [enrollments]);

  const sortedAttendance = useMemo(() => {
    return [...attendance].sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-4 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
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
            <div className="font-display text-base font-bold text-slate-900 truncate">
              PTUT Student Portal
            </div>
            <div className="text-xs text-slate-500 truncate">
              {linkedStudent ? linkedStudent.fullName : profile.displayName} · Student Account ·{' '}
              {user.email}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Dashboard
          </button>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-6 lg:p-8 space-y-8">
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs">
            {errorMsg}
          </div>
        )}

        {/* Student Profile & Linking Status */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-5 h-5 text-teal-700" />
              <div>
                <h1 className="font-display text-lg font-semibold text-slate-900">
                  {linkedStudent ? linkedStudent.fullName : profile.displayName}
                </h1>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {linkedStudent
                    ? `${linkedStudent.rollNumber} · ${linkedStudent.department} · Semester ${linkedStudent.semester} (Section ${linkedStudent.section})`
                    : `Student Account · ${profile.rollNumber || 'Roll Number Pending Link'}`}
                </p>
              </div>
            </div>
            <div className="text-xs font-medium text-slate-600">
              {linkedStudent ? 'Linked to Institutional Roster' : 'Awaiting Roster Link by Admin'}
            </div>
          </div>

          {linkedStudent ? (
            <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Account Email</div>
                <div className="font-medium text-slate-900 mt-0.5">{user.email}</div>
              </div>
              <div>
                <div className="text-slate-500">Institutional Email</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {studentContact?.email || user.email}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Enrollment Status</div>
                <div className="font-medium text-emerald-700 capitalize mt-0.5">
                  {linkedStudent.status}
                </div>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveProfile}
              className="border-t border-slate-200 pt-5 space-y-4"
            >
              <p className="text-xs text-slate-600">
                Enter your university Roll Number and details below so your department administrator can link your Google account to your official enrolled classes and attendance records.
              </p>

              {savedNotice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-3 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  {savedNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    minLength={2}
                    maxLength={100}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(sanitizeCode(e.target.value, 32))}
                    placeholder="BSSE-24-01"
                    maxLength={32}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    minLength={2}
                    maxLength={100}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Student Details'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 4-Column KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Enrolled Classes</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {enrollments.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">Current semester</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Attendance Rate</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {attendanceStats.rate !== null ? `${attendanceStats.rate}%` : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {attendanceStats.total} session{attendanceStats.total === 1 ? '' : 's'} marked
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Present & Late</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {attendanceStats.present + attendanceStats.late}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {attendanceStats.present} present · {attendanceStats.late} late
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Absences</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-red-700 tabular-nums">
              {attendanceStats.absent}
            </div>
            <div className="mt-1 text-xs text-slate-500">Total recorded absences</div>
          </div>
        </section>

        {/* Timetable & Attendance Log */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                My Class Timetable
              </h2>
            </div>

            {sortedEnrollments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                <BookOpen className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                No enrolled classes linked to your account yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {sortedEnrollments.map((enr) => (
                  <div key={enr.id} className="p-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {enr.subjectTitle}
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        {enr.subjectCode} · {enr.sectionName} · {enr.teacherName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-slate-800">{enr.dayOfWeek}</div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        {enr.startTime}–{enr.endTime} · {enr.room}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                My Attendance History
              </h2>
            </div>

            {sortedAttendance.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No attendance marks recorded for your account yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Course</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {sortedAttendance.map((att) => (
                      <tr key={att.id}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                          {att.date}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{att.subjectTitle}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {att.subjectCode} · {att.sectionName}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-semibold capitalize ${
                            att.status === 'present'
                              ? 'text-emerald-700'
                              : att.status === 'late'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {att.status}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {att.remarks || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
