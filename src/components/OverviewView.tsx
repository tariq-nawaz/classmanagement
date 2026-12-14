import { AlertTriangle, ArrowRight, Calendar, Database, ShieldCheck, Users } from 'lucide-react';
import type {
  ActiveTab,
  AttendanceSession,
  ClassSession,
  ScheduleConflict,
  Student,
  Subject,
  Teacher,
  UserWithEmail,
} from '../types/cms';

interface OverviewViewProps {
  isAdmin: boolean;
  registeredUsers: UserWithEmail[];
  students: Student[];
  teachers: Teacher[];
  subjects: Subject[];
  classes: ClassSession[];
  attendanceSessions: AttendanceSession[];
  conflicts: ScheduleConflict[];
  seeding: boolean;
  onSeedSampleData: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function OverviewView({
  isAdmin,
  registeredUsers,
  students,
  teachers,
  subjects,
  classes,
  attendanceSessions,
  conflicts,
  seeding,
  onSeedSampleData,
  onNavigate,
}: OverviewViewProps) {
  const activeStudents = students.filter((s) => s.status === 'active').length;
  const activeTeachers = teachers.filter((t) => t.status === 'active').length;
  const scheduledClasses = classes.filter((c) => c.status === 'scheduled').length;

  const totalMarked = attendanceSessions.reduce((acc, s) => acc + s.totalMarked, 0);
  const totalPresentOrLate = attendanceSessions.reduce(
    (acc, s) => acc + s.presentCount + s.lateCount,
    0
  );
  const meanAttendancePct =
    totalMarked > 0 ? Math.round((totalPresentOrLate / totalMarked) * 100) : null;

  const unlinkedStudentAccounts = registeredUsers.filter(
    (u) => u.role === 'student' && !students.some((s) => s.studentUid === u.uid)
  );

  const isEmpty =
    students.length === 0 &&
    teachers.length === 0 &&
    subjects.length === 0 &&
    classes.length === 0;

  return (
    <div className="space-y-8">
      {isAdmin && unlinkedStudentAccounts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-sm font-semibold text-amber-950">
                {unlinkedStudentAccounts.length} Signed-In Student Account
                {unlinkedStudentAccounts.length === 1 ? '' : 's'} Pending Roster Link
              </h2>
              <p className="text-xs text-amber-900 mt-0.5">
                {unlinkedStudentAccounts
                  .slice(0, 3)
                  .map((u) =>
                    u.rollNumber ? `${u.displayName} (${u.rollNumber})` : u.displayName
                  )
                  .join(', ')}
                {unlinkedStudentAccounts.length > 3
                  ? ` and ${unlinkedStudentAccounts.length - 3} more`
                  : ''}{' '}
                can be linked or added to the institutional student roster in Access & Roles.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('access')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Manage Real Accounts
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isEmpty && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Start with Real Department Records
            </h2>
            <p className="text-sm text-slate-600">
              Add real faculty, subjects, students, and classes using the navigation tabs, or optionally preload sample Software Engineering Technology curriculum records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isAdmin && registeredUsers.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('access')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 shrink-0" />
                Onboard Signed-In Users ({registeredUsers.length})
              </button>
            )}
            <button
              type="button"
              onClick={onSeedSampleData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4 shrink-0" />
              {seeding ? 'Loading Sample Data...' : 'Optional: Load Sample Curriculum'}
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Enrolled Students</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {students.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeStudents} active · {students.length - activeStudents} inactive
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('teachers')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Faculty & Subjects</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {teachers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeTeachers} active faculty · {subjects.length} subjects
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Scheduled Classes</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {scheduledClasses}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {conflicts.length === 0
              ? 'Zero timetable conflicts'
              : `${conflicts.length} schedule conflict${conflicts.length === 1 ? '' : 's'} detected`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">Mean Attendance Rate</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {meanAttendancePct !== null ? `${meanAttendancePct}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {attendanceSessions.length} session{attendanceSessions.length === 1 ? '' : 's'} logged
          </div>
        </button>
      </section>

      {/* Schedule Conflict Notice (only if conflicts exist) */}
      {conflicts.length > 0 && (
        <section className="bg-red-50 border border-red-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-red-900">
                {conflicts.length} Scheduling Conflict{conflicts.length === 1 ? '' : 's'} Detected
              </h3>
              <p className="text-xs text-red-800 mt-1">
                {conflicts[0].type === 'teacher' ? 'Instructor' : 'Room'} clash on{' '}
                {conflicts[0].dayOfWeek}: {conflicts[0].resourceName} is double-booked between{' '}
                {conflicts[0].classA.subjectCode} ({conflicts[0].classA.startTime}–
                {conflicts[0].classA.endTime}) and {conflicts[0].classB.subjectCode} (
                {conflicts[0].classB.startTime}–{conflicts[0].classB.endTime}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-lg hover:bg-red-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Resolve in Schedule
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Real Registered Accounts Snapshot for Admins */}
      {isAdmin && registeredUsers.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Real Registered Accounts ({registeredUsers.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('access')}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap"
            >
              Manage Roles & Links
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Account Holder</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Roster Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {registeredUsers.slice(0, 6).map((u) => {
                  const linkedStu = students.find((s) => s.studentUid === u.uid);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">{u.displayName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.email || u.uid}</td>
                      <td className="py-3 px-4 text-xs font-medium capitalize text-slate-700">
                        {u.role}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-600">
                        {u.role === 'student'
                          ? linkedStu
                            ? `Linked · ${linkedStu.rollNumber}`
                            : u.rollNumber
                              ? `Pending Link (${u.rollNumber})`
                              : 'Pending Roll Number'
                          : 'Staff Access'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Main Split: Active Classes & Recent Attendance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Active Class Timetable
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap"
            >
              Manage Schedule
            </button>
          </div>

          {classes.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">No classes scheduled yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Schedule First Class
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Course</th>
                    <th className="py-2.5 px-4">Instructor</th>
                    <th className="py-2.5 px-4">Day & Time</th>
                    <th className="py-2.5 px-4">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {classes.slice(0, 6).map((cls) => (
                    <tr key={cls.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{cls.subjectTitle}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {cls.subjectCode} · {cls.sectionName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{cls.teacherName}</td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{cls.dayOfWeek}</div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums">
                          {cls.startTime}–{cls.endTime}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{cls.room}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Recent Attendance Registers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap"
            >
              Mark Attendance
            </button>
          </div>

          {attendanceSessions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">No attendance sessions recorded yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Open Attendance Register
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {attendanceSessions.slice(0, 6).map((session) => {
                const pct =
                  session.totalMarked > 0
                    ? Math.round(
                        ((session.presentCount + session.lateCount) / session.totalMarked) * 100
                      )
                    : 0;
                return (
                  <div
                    key={session.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {session.subjectTitle}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {session.subjectCode} · {session.sectionName} · {session.date}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {pct}%
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {session.presentCount}P / {session.lateCount}L / {session.absentCount}A
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
