import { useMemo, useState } from 'react';
import { Bot, Download, Printer, Send } from 'lucide-react';
import type {
  AttendanceSession,
  ClassSession,
  CopilotResponse,
  ScheduleConflict,
  Student,
  Subject,
  Teacher,
} from '../types/cms';

interface ReportsCopilotViewProps {
  students: Student[];
  teachers: Teacher[];
  subjects: Subject[];
  classes: ClassSession[];
  attendanceSessions: AttendanceSession[];
  conflicts: ScheduleConflict[];
}

const PRESET_PROMPTS = [
  'Audit the current class timetable for room or instructor conflicts and suggest conflict-free alternatives.',
  'Summarize attendance performance across all logged class sessions and highlight low-attendance risks.',
  'Analyze faculty teaching load distribution across scheduled courses and credit hours.',
];

export function ReportsCopilotView({
  students,
  teachers,
  subjects,
  classes,
  attendanceSessions,
  conflicts,
}: ReportsCopilotViewProps) {
  const [question, setQuestion] = useState(PRESET_PROMPTS[0]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiResult, setAiResult] = useState<CopilotResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const facultyWorkload = useMemo(() => {
    return teachers.map((t) => {
      const assigned = classes.filter(
        (c) => c.teacherId === t.id && c.status !== 'cancelled'
      );
      return {
        teacher: t,
        classCount: assigned.length,
        sections: assigned.map((a) => `${a.subjectCode} (${a.sectionName})`).join(', '),
      };
    });
  }, [teachers, classes]);

  const exportAttendanceCsv = () => {
    const header = [
      'Date',
      'Subject Code',
      'Subject Title',
      'Section',
      'Present',
      'Late',
      'Absent',
      'Total Marked',
      'Attendance %',
      'Status',
    ];
    const rows = attendanceSessions.map((s) => {
      const pct =
        s.totalMarked > 0
          ? Math.round(((s.presentCount + s.lateCount) / s.totalMarked) * 100)
          : 0;
      return [
        s.date,
        s.subjectCode,
        `"${s.subjectTitle.replace(/"/g, '""')}"`,
        `"${s.sectionName.replace(/"/g, '""')}"`,
        String(s.presentCount),
        String(s.lateCount),
        String(s.absentCount),
        String(s.totalMarked),
        `${pct}%`,
        s.status,
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ptut_attendance_report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const runCopilot = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setLoadingAi(true);
    setAiError(null);

    try {
      const context = {
        stats: {
          totalStudents: students.length,
          activeStudents: students.filter((s) => s.status === 'active').length,
          totalTeachers: teachers.length,
          totalSubjects: subjects.length,
          totalClasses: classes.length,
          conflictCount: conflicts.length,
        },
        teachers: teachers.map((t) => ({
          code: t.employeeCode,
          name: t.fullName,
          designation: t.designation,
          specialization: t.specialization,
          status: t.status,
        })),
        classes: classes.map((c) => ({
          subjectCode: c.subjectCode,
          subjectTitle: c.subjectTitle,
          section: c.sectionName,
          teacher: c.teacherName,
          day: c.dayOfWeek,
          time: `${c.startTime}-${c.endTime}`,
          room: c.room,
          capacity: c.capacity,
          status: c.status,
        })),
        conflicts: conflicts.map((cf) => ({
          type: cf.type,
          day: cf.dayOfWeek,
          resource: cf.resourceName,
          classA: `${cf.classA.subjectCode} (${cf.classA.startTime}-${cf.classA.endTime})`,
          classB: `${cf.classB.subjectCode} (${cf.classB.startTime}-${cf.classB.endTime})`,
        })),
        attendanceSessions: attendanceSessions.map((s) => ({
          date: s.date,
          subjectCode: s.subjectCode,
          section: s.sectionName,
          present: s.presentCount,
          late: s.lateCount,
          absent: s.absentCount,
          totalMarked: s.totalMarked,
          status: s.status,
        })),
      };

      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, context }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Copilot request failed.');
      }
      setAiResult(data as CopilotResponse);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI copilot.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* AI Academic Copilot Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-teal-700" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                PTUT Scheduling & Attendance Copilot
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Analyze live timetable clashes, faculty teaching load, and attendance trends from your current database records.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESET_PROMPTS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setQuestion(preset);
                runCopilot(preset);
              }}
              disabled={loadingAi}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer text-left"
            >
              {idx === 0
                ? 'Audit Timetable Conflicts'
                : idx === 1
                  ? 'Analyze Attendance Trends'
                  : 'Check Faculty Workload'}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCopilot(question);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={2000}
            placeholder="Ask about schedule clashes, room usage, or attendance..."
            className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
          />
          <button
            type="submit"
            disabled={loadingAi || !question.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            {loadingAi ? 'Analyzing...' : 'Run Analysis'}
          </button>
        </form>

        {aiError && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3.5 text-xs leading-relaxed">
            {aiError}
          </div>
        )}

        {aiResult && (
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <p className="text-sm text-slate-800 leading-relaxed">{aiResult.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-2">Key Findings</h3>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {aiResult.highlights.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  Recommended Actions
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {aiResult.recommendedActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Exportable Reports Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Department Attendance & Workload Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {attendanceSessions.length} attendance sessions · {facultyWorkload.length} faculty members
            </p>
          </div>

          <div className="flex items-center gap-2.5 no-print">
            <button
              type="button"
              onClick={exportAttendanceCsv}
              disabled={attendanceSessions.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
          </div>
        </div>

        <div className="p-6 space-y-8">
          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-3">
              Faculty Teaching Load
            </h3>
            {facultyWorkload.length === 0 ? (
              <p className="text-xs text-slate-500">No faculty data available.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Instructor</th>
                      <th className="py-2.5 px-4 text-right">Assigned Classes</th>
                      <th className="py-2.5 px-4">Sections</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {facultyWorkload.map(({ teacher, classCount, sections }) => (
                      <tr key={teacher.id}>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                          {teacher.employeeCode}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {teacher.fullName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {classCount}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-mono text-slate-600">
                          {sections || 'Unassigned'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-3">
              Attendance Session Breakdown
            </h3>
            {attendanceSessions.length === 0 ? (
              <p className="text-xs text-slate-500">No attendance sessions logged yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Course</th>
                      <th className="py-2.5 px-4">Section</th>
                      <th className="py-2.5 px-4 text-right">Present</th>
                      <th className="py-2.5 px-4 text-right">Late</th>
                      <th className="py-2.5 px-4 text-right">Absent</th>
                      <th className="py-2.5 px-4 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {attendanceSessions.map((s) => {
                      const pct =
                        s.totalMarked > 0
                          ? Math.round(((s.presentCount + s.lateCount) / s.totalMarked) * 100)
                          : 0;
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                            {s.date}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-mono text-xs text-slate-500 mr-2">
                              {s.subjectCode}
                            </span>
                            <span className="font-medium text-slate-900">{s.subjectTitle}</span>
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono text-slate-700">
                            {s.sectionName}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                            {s.presentCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                            {s.lateCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700">
                            {s.absentCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {pct}%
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
      </section>
    </div>
  );
}
