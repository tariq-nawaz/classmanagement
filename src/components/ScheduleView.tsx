import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  type ClassSession,
  type DayOfWeek,
  type Enrollment,
  type ScheduleConflict,
  type Student,
  type Subject,
  type Teacher,
} from '../types/cms';
import {
  detectScheduleConflicts,
  enrollStudentInClass,
  removeClassSession,
  saveClassSession,
  subscribeClassEnrollments,
  unenrollStudentFromClass,
} from '../services/cmsService';
import { validateClassInput } from '../lib/validation';

interface ScheduleViewProps {
  uid: string;
  isAdmin: boolean;
  classes: ClassSession[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  conflicts: ScheduleConflict[];
  onRefresh: () => Promise<void>;
}

type ScheduleSubTab = 'timetable' | 'directory' | 'conflicts';

export function ScheduleView({
  uid,
  isAdmin,
  classes,
  subjects,
  teachers,
  students,
  conflicts,
  onRefresh,
}: ScheduleViewProps) {
  const [subTab, setSubTab] = useState<ScheduleSubTab>('timetable');
  const [searchTerm, setSearchTerm] = useState('');
  const [dayFilter, setDayFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassSession | null>(null);
  const [sectionName, setSectionName] = useState('BSSE-5A');
  const [subjectId, setSubjectId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [room, setRoom] = useState('SE Lab 01');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('Monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [semester, setSemester] = useState(5);
  const [capacity, setCapacity] = useState(45);
  const [status, setStatus] = useState<'scheduled' | 'completed' | 'cancelled'>('scheduled');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [enrollmentClass, setEnrollmentClass] = useState<ClassSession | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [enrollError, setEnrollError] = useState<string | null>(null);

  const filteredClasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return classes.filter((c) => {
      if (dayFilter !== 'all' && c.dayOfWeek !== dayFilter) return false;
      if (!q) return true;
      return (
        c.subjectCode.toLowerCase().includes(q) ||
        c.subjectTitle.toLowerCase().includes(q) ||
        c.teacherName.toLowerCase().includes(q) ||
        c.room.toLowerCase().includes(q) ||
        c.sectionName.toLowerCase().includes(q)
      );
    });
  }, [classes, searchTerm, dayFilter]);

  const conflictClassIds = useMemo(() => {
    const ids = new Set<string>();
    conflicts.forEach((c) => {
      ids.add(c.classA.id);
      ids.add(c.classB.id);
    });
    return ids;
  }, [conflicts]);

  const openCreateModal = () => {
    setEditingClass(null);
    setSectionName('BSSE-5A');
    setSubjectId(subjects[0]?.id || '');
    setTeacherId(teachers[0]?.id || '');
    setRoom('SE Lab 01');
    setDayOfWeek('Monday');
    setStartTime('09:00');
    setEndTime('10:30');
    setSemester(subjects[0]?.semester || 5);
    setCapacity(45);
    setStatus('scheduled');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (cls: ClassSession) => {
    setEditingClass(cls);
    setSectionName(cls.sectionName);
    setSubjectId(cls.subjectId);
    setTeacherId(cls.teacherId);
    setRoom(cls.room);
    setDayOfWeek(cls.dayOfWeek);
    setStartTime(cls.startTime);
    setEndTime(cls.endTime);
    setSemester(cls.semester);
    setCapacity(cls.capacity);
    setStatus(cls.status);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const err = validateClassInput({
      sectionName,
      subjectId,
      teacherId,
      room,
      startTime,
      endTime,
      semester,
      capacity,
    });
    if (err) {
      setFormError(err);
      return;
    }

    const subj = subjects.find((s) => s.id === subjectId);
    const tchr = teachers.find((t) => t.id === teacherId);
    if (!subj || !tchr) {
      setFormError('Selected subject or teacher could not be found.');
      return;
    }

    const candidate: ClassSession = {
      id: editingClass?.id || '__candidate__',
      sectionName: sectionName.trim(),
      subjectId: subj.id,
      subjectCode: subj.code,
      subjectTitle: subj.title,
      teacherId: tchr.id,
      teacherName: tchr.fullName,
      room: room.trim(),
      dayOfWeek,
      startTime,
      endTime,
      semester,
      capacity,
      status,
      ownerId: uid,
    };

    const prospectiveList = classes
      .filter((c) => c.id !== editingClass?.id)
      .concat(candidate);
    const foundConflicts = detectScheduleConflicts(prospectiveList).filter(
      (cf) => cf.classA.id === candidate.id || cf.classB.id === candidate.id
    );

    if (foundConflicts.length > 0 && status !== 'cancelled') {
      const first = foundConflicts[0];
      const other = first.classA.id === candidate.id ? first.classB : first.classA;
      setFormError(
        `${first.type === 'teacher' ? 'Instructor' : 'Room'} conflict on ${first.dayOfWeek}: ${first.resourceName} is already scheduled for ${other.subjectCode} (${other.startTime}-${other.endTime}). Adjust the slot, room, or instructor.`
      );
      return;
    }

    setSaving(true);
    try {
      await saveClassSession(uid, {
        id: editingClass?.id,
        sectionName,
        subjectId: subj.id,
        subjectCode: subj.code,
        subjectTitle: subj.title,
        teacherId: tchr.id,
        teacherName: tchr.fullName,
        room,
        dayOfWeek,
        startTime,
        endTime,
        semester,
        capacity,
        status,
      });
      await onRefresh();
      setModalOpen(false);
    } catch (saveErr) {
      setFormError(saveErr instanceof Error ? saveErr.message : 'Failed to save class.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: ClassSession) => {
    await removeClassSession(cls.id);
    await onRefresh();
  };

  useEffect(() => {
    if (!enrollmentClass?.id) {
      setEnrollments([]);
      return;
    }
    setEnrollLoading(true);
    setEnrollError(null);
    return subscribeClassEnrollments(
      enrollmentClass.id,
      (list) => {
        setEnrollments(list);
        setEnrollLoading(false);
      },
      (msg) => {
        setEnrollError(msg);
        setEnrollLoading(false);
      }
    );
  }, [enrollmentClass?.id]);

  const openEnrollmentsDrawer = (cls: ClassSession) => {
    setEnrollmentClass(cls);
    setEnrollError(null);
  };

  const handleEnrollStudent = async () => {
    if (!enrollmentClass || !selectedStudentId) return;
    setEnrollError(null);
    if (enrollments.length >= enrollmentClass.capacity) {
      setEnrollError(`Class capacity (${enrollmentClass.capacity}) has been reached.`);
      return;
    }
    const stu = students.find((s) => s.id === selectedStudentId);
    if (!stu) return;
    await enrollStudentInClass(uid, enrollmentClass, stu);
  };

  const handleUnenroll = async (studentId: string) => {
    if (!enrollmentClass) return;
    await unenrollStudentFromClass(enrollmentClass.id, studentId);
  };

  const availableStudentsForEnrollment = useMemo(() => {
    const enrolledIds = new Set(enrollments.map((e) => e.studentId));
    return students.filter((s) => s.status === 'active' && !enrolledIds.has(s.id));
  }, [students, enrollments]);

  useEffect(() => {
    if (!enrollmentClass) return;
    if (
      !selectedStudentId ||
      !availableStudentsForEnrollment.some((s) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(availableStudentsForEnrollment[0]?.id || '');
    }
  }, [enrollmentClass, selectedStudentId, availableStudentsForEnrollment]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('timetable')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'timetable'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly Timetable
          </button>
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'directory'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Class Directory ({classes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('conflicts')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'conflicts'
                ? 'bg-white text-slate-900 shadow-xs'
                : conflicts.length > 0
                  ? 'text-red-700 hover:text-red-900'
                  : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Conflict Audit ({conflicts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search code, teacher, room..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 w-56"
            />
          </div>

          <select
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="all">All Days</option>
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={subjects.length === 0 || teachers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            Schedule Class
          </button>
        </div>
      </div>

      {(subjects.length === 0 || teachers.length === 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
          Add at least one Subject and one Teacher before scheduling a new class section.
        </div>
      )}

      {/* SubTab: Weekly Timetable */}
      {subTab === 'timetable' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const dayClasses = filteredClasses
              .filter((c) => c.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));

            return (
              <div
                key={day}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900">{day}</h3>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {dayClasses.length} class{dayClasses.length === 1 ? '' : 'es'}
                  </span>
                </div>

                {dayClasses.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    No classes scheduled
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {dayClasses.map((cls) => {
                      const hasConflict = conflictClassIds.has(cls.id);
                      const locked = cls.status === 'completed' && !isAdmin;
                      return (
                        <div key={cls.id} className="p-4 space-y-2 hover:bg-slate-50 transition-colors">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {cls.subjectTitle}
                              </div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                {cls.subjectCode} · {cls.sectionName} · {cls.startTime}–{cls.endTime}
                              </div>
                            </div>
                            {hasConflict && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Conflict
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-600">
                            {cls.teacherName} · {cls.room} · {cls.status}
                          </div>

                          <div className="flex items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => openEnrollmentsDrawer(cls)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Enrollments
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => openEditModal(cls)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            )}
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
      )}

      {/* SubTab: Class Directory */}
      {subTab === 'directory' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredClasses.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No class sections match your filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Subject & Section</th>
                    <th className="py-3 px-4">Instructor</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4 text-right">Capacity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredClasses.map((cls) => {
                    const locked = cls.status === 'completed' && !isAdmin;
                    return (
                      <tr key={cls.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{cls.subjectTitle}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {cls.subjectCode} · {cls.sectionName} · Sem {cls.semester}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{cls.teacherName}</td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{cls.dayOfWeek}</div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums">
                            {cls.startTime}–{cls.endTime}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{cls.room}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {cls.capacity}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 capitalize">
                          {cls.status}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEnrollmentsDrawer(cls)}
                              className="px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded cursor-pointer"
                            >
                              Roster
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => openEditModal(cls)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                                title="Edit class"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(cls)}
                              className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                              title="Delete class"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SubTab: Conflict Audit */}
      {subTab === 'conflicts' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          {conflicts.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm font-medium text-slate-900">
                No timetable conflicts detected.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                All active class sections have distinct instructor and room assignments across time slots.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {conflicts.map((cf) => (
                <div
                  key={cf.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {cf.type === 'teacher' ? 'Instructor Overlap' : 'Room Double-Booking'} ·{' '}
                      {cf.dayOfWeek} · {cf.resourceName}
                    </div>
                    <p className="text-xs text-slate-600 font-mono tabular-nums">
                      {cf.classA.subjectCode} ({cf.classA.sectionName}, {cf.classA.startTime}–
                      {cf.classA.endTime}) overlaps with {cf.classB.subjectCode} (
                      {cf.classB.sectionName}, {cf.classB.startTime}–{cf.classB.endTime})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(cf.classB)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Edit {cf.classB.subjectCode}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingClass ? 'Edit Scheduled Class' : 'Schedule New Class'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-xs leading-relaxed">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveClass} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSubjectId(nextId);
                      const found = subjects.find((s) => s.id === nextId);
                      if (found) setSemester(found.semester);
                    }}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Instructor
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Section Name
                  </label>
                  <input
                    type="text"
                    value={sectionName}
                    onChange={(e) => setSectionName(e.target.value)}
                    maxLength={40}
                    required
                    placeholder="BSSE-5A"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Room / Lab
                  </label>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    maxLength={40}
                    required
                    placeholder="SE Lab 01"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Day of Week
                  </label>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as 'scheduled' | 'completed' | 'cancelled')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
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
                    Seat Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enrollment Drawer */}
      {enrollmentClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white border-l border-slate-200 max-w-md w-full h-full flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Class Enrollment Roster
                </h2>
                <p className="text-xs text-slate-500 font-mono">
                  {enrollmentClass.subjectCode} · {enrollmentClass.sectionName} ·{' '}
                  {enrollments.length}/{enrollmentClass.capacity} seats
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnrollmentClass(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 border-b border-slate-200 space-y-3 bg-slate-50">
              {enrollError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {enrollError}
                </div>
              )}
              <div className="flex gap-2">
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  disabled={availableStudentsForEnrollment.length === 0}
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                >
                  {availableStudentsForEnrollment.length === 0 ? (
                    <option value="">All active students enrolled</option>
                  ) : (
                    availableStudentsForEnrollment.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.rollNumber} — {s.fullName}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleEnrollStudent}
                  disabled={!selectedStudentId}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Enroll
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {enrollLoading ? (
                <div className="p-6 text-xs text-slate-500">Loading enrolled students...</div>
              ) : enrollments.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No students enrolled in this class yet.
                </div>
              ) : (
                enrollments.map((enr) => (
                  <div
                    key={enr.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{enr.studentName}</div>
                      <div className="text-xs font-mono text-slate-500">{enr.rollNumber}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnenroll(enr.studentId)}
                      className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
