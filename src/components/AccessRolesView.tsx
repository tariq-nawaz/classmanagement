import { useState } from 'react';
import { Link2, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';
import type { Student, Teacher, UserRole, UserWithEmail } from '../types/cms';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  createAndLinkStudentFromUser,
  createTeacherFromUser,
  linkStudentToUserAccount,
  updateUserRole,
} from '../services/cmsService';
import { sanitizeCode } from '../lib/validation';

interface AccessRolesViewProps {
  adminUid: string;
  users: UserWithEmail[];
  students: Student[];
  teachers: Teacher[];
  onRefreshWorkspace: () => Promise<void>;
}

export function AccessRolesView({
  adminUid,
  users,
  students,
  teachers,
  onRefreshWorkspace,
}: AccessRolesViewProps) {
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [onboardingUser, setOnboardingUser] = useState<UserWithEmail | null>(null);
  const [rollNumber, setRollNumber] = useState('');
  const [semester, setSemester] = useState(5);
  const [section, setSection] = useState('A');

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync accounts.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleRoleChange = async (target: UserWithEmail, nextRole: UserRole) => {
    setBusyUid(target.uid);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await updateUserRole(adminUid, target, nextRole);
      setNoticeMsg(`Updated ${target.displayName} to ${nextRole}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleLinkStudent = async (targetUser: UserWithEmail, studentId: string) => {
    setBusyUid(targetUser.uid);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const stu = students.find((s) => s.id === studentId);
      if (stu) {
        await linkStudentToUserAccount(stu, targetUser.uid);
        setNoticeMsg(`Linked ${targetUser.displayName} to ${stu.rollNumber}.`);
      } else {
        const prevStu = students.find(
          (s) => s.studentUid === targetUser.uid || s.id === targetUser.linkedStudentId
        );
        if (prevStu) {
          await linkStudentToUserAccount(prevStu, '');
          setNoticeMsg(`Unlinked ${targetUser.displayName} from ${prevStu.rollNumber}.`);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to link student record.');
    } finally {
      setBusyUid(null);
    }
  };

  const openStudentCreate = (u: UserWithEmail) => {
    setOnboardingUser(u);
    setRollNumber(u.rollNumber || 'BSSE-24-');
    setSemester(5);
    setSection('A');
    setErrorMsg(null);
    setNoticeMsg(null);
  };

  const handleCreateAndLinkStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingUser) return;
    const cleanRoll = sanitizeCode(rollNumber, 32);
    if (cleanRoll.length < 2) {
      setErrorMsg('Enter a valid Roll Number (e.g. BSSE-24-01).');
      return;
    }

    setBusyUid(onboardingUser.uid);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await createAndLinkStudentFromUser(adminUid, onboardingUser, {
        rollNumber: cleanRoll,
        semester,
        section,
      });
      setNoticeMsg(
        `Created real student record (${cleanRoll}) and linked ${onboardingUser.displayName}.`
      );
      setOnboardingUser(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create student record.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddUserToFaculty = async (u: UserWithEmail) => {
    setBusyUid(u.uid);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const nextIndex = teachers.length + 1;
      const empCode = `FAC-SE-${String(nextIndex).padStart(2, '0')}`;
      await createTeacherFromUser(adminUid, u, {
        employeeCode: empCode,
        designation: u.role === 'admin' ? 'Department Administrator' : 'Lecturer',
        specialization: 'Software Engineering Technology',
      });
      setNoticeMsg(`Added ${u.displayName} (${empCode}) to the Faculty directory.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add user to faculty directory.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Account Roles & Real User Onboarding
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              All new Google accounts start as Student. Assign Faculty or Admin roles here, or create and link real Student and Faculty roster profiles directly from signed-in accounts. Changes sync live without reloading.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Sync Accounts
        </button>
      </div>

      {noticeMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 text-xs font-medium">
          {noticeMsg}
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs">
          {errorMsg}
        </div>
      )}

      {onboardingUser && (
        <form
          onSubmit={handleCreateAndLinkStudent}
          className="bg-white border border-teal-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Create & Link Student Profile for {onboardingUser.displayName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Uses real account email ({onboardingUser.email || onboardingUser.uid}) and department ({onboardingUser.department}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOnboardingUser(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Roll Number
              </label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(sanitizeCode(e.target.value, 32))}
                placeholder="BSSE-24-01"
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Semester (1-12)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Section
              </label>
              <input
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                maxLength={16}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyUid === onboardingUser.uid}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {busyUid === onboardingUser.uid ? 'Creating & Linking...' : 'Create & Link Student'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No registered accounts found yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">User & Email</th>
                  <th className="py-3 px-4">Submitted Roll No.</th>
                  <th className="py-3 px-4">Portal Role</th>
                  <th className="py-3 px-4">Institutional Roster Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => {
                  const isBootstrap = u.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
                  const linkedStu = students.find((s) => s.studentUid === u.uid);
                  const matchingTeacher = teachers.find(
                    (t) => t.fullName.trim().toLowerCase() === u.displayName.trim().toLowerCase()
                  );
                  const isBusy = busyUid === u.uid;

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{u.displayName}</div>
                        <div className="text-xs text-slate-500">
                          {u.email || u.uid}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {u.rollNumber || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          disabled={isBootstrap || isBusy}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-100"
                        >
                          <option value="student">Student</option>
                          <option value="teacher">Teacher / Faculty</option>
                          <option value="admin">Department Admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        {u.role === 'student' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <select
                                value={linkedStu?.id || ''}
                                disabled={isBusy}
                                onChange={(e) => handleLinkStudent(u, e.target.value)}
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 max-w-xs"
                              >
                                <option value="">Unlinked</option>
                                {students.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.rollNumber} — {s.fullName}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {!linkedStu && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openStudentCreate(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                Create & Link
                              </button>
                            )}
                          </div>
                        ) : matchingTeacher ? (
                          <span className="text-xs font-mono text-emerald-700">
                            Faculty · {matchingTeacher.employeeCode}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAddUserToFaculty(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Add to Faculty Directory
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
