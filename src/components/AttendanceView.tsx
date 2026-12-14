import { useEffect, useState } from 'react';
import { Check, Lock, Save } from 'lucide-react';
import type {
  AttendanceSession,
  ClassSession,
  Enrollment,
  Student,
} from '../types/cms';
import {
  loadAttendanceRecords,
  loadClassEnrollments,
  saveAttendanceSessionWithRecords,
} from '../services/cmsService';

interface AttendanceViewProps {
  uid: string;
  isAdmin: boolean;
  classes: ClassSession[];
  students: Student[];
  attendanceSessions: AttendanceSession[];
  onRefresh: () => Promise<void>;
}

interface DraftRow {
  studentId: string;
  rollNumber: string;
  studentName: string;
  status: 'present' | 'absent' | 'late';
  remarks: string;
}

export function AttendanceView({
  uid,
  isAdmin,
  classes,
  students,
  attendanceSessions,
  onRefresh,
}: AttendanceViewProps) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const currentClass = classes.find((c) => c.id === selectedClassId) || null;
  const sessionId = selectedClassId ? `${selectedClassId}_${selectedDate}` : '';
  const existingSession = attendanceSessions.find((s) => s.id === sessionId) || null;
  const isLocked = existingSession?.status === 'finalized' && !isAdmin;

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!selectedClassId) {
        setRows([]);
        return;
      }
      setLoadingRoster(true);
      setSaveNotice(null);
      setErrorMsg(null);
      try {
        const [enrollments, existingRecords] = await Promise.all([
          loadClassEnrollments(selectedClassId),
          loadAttendanceRecords(`${selectedClassId}_${selectedDate}`),
        ]);
        if (!active) return;

        const recordMap = new Map(existingRecords.map((r) => [r.studentId, r]));
        const nextRows: DraftRow[] = enrollments.map((enr: Enrollment) => {
          const prev = recordMap.get(enr.studentId);
          return {
            studentId: enr.studentId,
            rollNumber: enr.rollNumber,
            studentName: enr.studentName,
            status: prev?.status || 'present',
            remarks: prev?.remarks || '',
          };
        });
        setRows(nextRows);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load class roster.');
        }
      } finally {
        if (active) setLoadingRoster(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [selectedClassId, selectedDate]);

  const updateRowStatus = (studentId: string, status: 'present' | 'absent' | 'late') => {
    if (isLocked) return;
    setRows((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, status } : r))
    );
  };

  const updateRowRemarks = (studentId: string, remarks: string) => {
    if (isLocked) return;
    setRows((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, remarks: remarks.slice(0, 200) } : r))
    );
  };

  const markAllPresent = () => {
    if (isLocked) return;
    setRows((prev) => prev.map((r) => ({ ...r, status: 'present' })));
  };

  const handleSave = async (finalize: boolean) => {
    if (!currentClass || rows.length === 0) return;
    setSaving(true);
    setSaveNotice(null);
    setErrorMsg(null);
    try {
      const uidMap = new Map(students.map((s) => [s.id, s.studentUid || '']));
      const enrichedRows = rows.map((r) => ({
        ...r,
        studentUid: uidMap.get(r.studentId) || '',
      }));
      await saveAttendanceSessionWithRecords(
        uid,
        currentClass,
        selectedDate,
        enrichedRows,
        finalize
      );
      await onRefresh();
      setSaveNotice(
        finalize
          ? 'Attendance session saved and finalized.'
          : 'Attendance register saved.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Class Section
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {classes.length === 0 ? (
                <option value="">No scheduled classes available</option>
              ) : (
                classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subjectCode} ({c.sectionName}) — {c.subjectTitle}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Session Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isLocked && rows.length > 0 && (
            <button
              type="button"
              onClick={markAllPresent}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Mark All Present
            </button>
          )}
          <button
            type="button"
            disabled={saving || isLocked || rows.length === 0}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Register'}
          </button>
          <button
            type="button"
            disabled={saving || isLocked || rows.length === 0}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-4 h-4" />
            Finalize Session
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {saveNotice}
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs">
          {errorMsg}
        </div>
      )}

      {isLocked && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs">
          This attendance session has been finalized and locked. Only an administrator can modify finalized registers.
        </div>
      )}

      {/* Attendance Marking Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {currentClass
                ? `${currentClass.subjectCode} · ${currentClass.subjectTitle} (${currentClass.sectionName})`
                : 'Attendance Roster'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {rows.length} enrolled student{rows.length === 1 ? '' : 's'} ·{' '}
              {existingSession ? `Status: ${existingSession.status}` : 'Unsaved session'}
            </p>
          </div>
          {rows.length > 0 && (
            <div className="text-xs font-mono text-slate-600 tabular-nums">
              {rows.filter((r) => r.status === 'present').length} Present ·{' '}
              {rows.filter((r) => r.status === 'late').length} Late ·{' '}
              {rows.filter((r) => r.status === 'absent').length} Absent
            </div>
          )}
        </div>

        {loadingRoster ? (
          <div className="p-8 text-sm text-slate-500">Loading enrolled students...</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No students are enrolled in this class section yet. Enroll students from Schedule & Classes first.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Roll Number</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Attendance Status</th>
                  <th className="py-3 px-4">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.map((row) => (
                  <tr key={row.studentId} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      {row.rollNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{row.studentName}</td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                        {(['present', 'late', 'absent'] as const).map((st) => {
                          const active = row.status === st;
                          const activeColor =
                            st === 'present'
                              ? 'bg-emerald-700 text-white'
                              : st === 'late'
                                ? 'bg-amber-600 text-white'
                                : 'bg-red-700 text-white';
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={isLocked}
                              onClick={() => updateRowStatus(row.studentId, st)}
                              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                active
                                  ? activeColor
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="text"
                        value={row.remarks}
                        disabled={isLocked}
                        onChange={(e) => updateRowRemarks(row.studentId, e.target.value)}
                        placeholder="Optional note..."
                        maxLength={200}
                        className="w-full max-w-xs px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historical Sessions Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Session History Log
          </h2>
        </div>
        {attendanceSessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No attendance registers logged yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Course & Section</th>
                  <th className="py-2.5 px-4 text-right">Present</th>
                  <th className="py-2.5 px-4 text-right">Late</th>
                  <th className="py-2.5 px-4 text-right">Absent</th>
                  <th className="py-2.5 px-4 text-right">Rate</th>
                  <th className="py-2.5 px-4">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {attendanceSessions.map((ses) => {
                  const pct =
                    ses.totalMarked > 0
                      ? Math.round(((ses.presentCount + ses.lateCount) / ses.totalMarked) * 100)
                      : 0;
                  return (
                    <tr
                      key={ses.id}
                      onClick={() => {
                        setSelectedClassId(ses.classId);
                        setSelectedDate(ses.date);
                      }}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                        {ses.date}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs text-slate-500 mr-2">
                          {ses.subjectCode}
                        </span>
                        <span className="font-medium text-slate-900">{ses.subjectTitle}</span>
                        <span className="text-xs text-slate-500 ml-2">({ses.sectionName})</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {ses.presentCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                        {ses.lateCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                        {ses.absentCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {pct}%
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-600 capitalize">
                        {ses.status}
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
