import { useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Student, StudentPrivate } from '../types/cms';
import {
  getStudentPrivateContact,
  removeStudent,
  saveStudent,
} from '../services/cmsService';
import { sanitizeCode, validateStudentInput } from '../lib/validation';

interface StudentsViewProps {
  uid: string;
  students: Student[];
  onRefresh: () => Promise<void>;
}

export function StudentsView({ uid, students, onRefresh }: StudentsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [rollNumber, setRollNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Software Engineering Technology');
  const [semester, setSemester] = useState(5);
  const [section, setSection] = useState('A');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [viewingContact, setViewingContact] = useState<StudentPrivate | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (semesterFilter !== 'all' && s.semester !== Number(semesterFilter)) return false;
      if (!q) return true;
      return (
        s.rollNumber.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.section.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      );
    });
  }, [students, searchTerm, semesterFilter]);

  const openCreate = () => {
    setEditing(null);
    setRollNumber('BSSE-24-');
    setFullName('');
    setDepartment('Software Engineering Technology');
    setSemester(5);
    setSection('A');
    setStatus('active');
    setEmail('');
    setPhone('');
    setGuardianPhone('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = async (stu: Student) => {
    setEditing(stu);
    setRollNumber(stu.rollNumber);
    setFullName(stu.fullName);
    setDepartment(stu.department);
    setSemester(stu.semester);
    setSection(stu.section);
    setStatus(stu.status);
    setEmail('');
    setPhone('');
    setGuardianPhone('');
    setFormError(null);
    setModalOpen(true);

    const contact = await getStudentPrivateContact(stu.id);
    if (contact) {
      setEmail(contact.email || '');
      setPhone(contact.phone || '');
      setGuardianPhone(contact.guardianPhone || '');
    }
  };

  const openContactDrawer = async (stu: Student) => {
    setViewingStudent(stu);
    setViewingContact(null);
    setLoadingContact(true);
    try {
      const contact = await getStudentPrivateContact(stu.id);
      setViewingContact(contact);
    } finally {
      setLoadingContact(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const err = validateStudentInput({
      rollNumber,
      fullName,
      department,
      semester,
      section,
      email,
    });
    if (err) {
      setFormError(err);
      return;
    }

    setSaving(true);
    try {
      await saveStudent(uid, {
        id: editing?.id,
        rollNumber,
        fullName,
        department,
        semester,
        section,
        status,
        studentUid: editing?.studentUid || '',
        email,
        phone,
        guardianPhone,
      });
      await onRefresh();
      setModalOpen(false);
    } catch (saveErr) {
      setFormError(saveErr instanceof Error ? saveErr.message : 'Failed to save student.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (stu: Student) => {
    await removeStudent(stu.id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search roll number, name..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 w-64"
            />
          </div>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          >
            <option value="all">All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
              <option key={sem} value={String(sem)}>
                Semester {sem}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Student
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">No students match the current filter.</p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Add First Student
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Roll Number</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Semester</th>
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 tabular-nums">
                      {stu.rollNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{stu.fullName}</td>
                    <td className="py-3 px-4 text-slate-600">{stu.department}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {stu.semester}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">{stu.section}</td>
                    <td className="py-3 px-4 text-xs font-medium capitalize text-slate-700">
                      {stu.status}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openContactDrawer(stu)}
                          className="p-1.5 text-slate-500 hover:text-teal-700 cursor-pointer"
                          title="View private contact"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(stu)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                          title="Edit student"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(stu)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="Delete student"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editing ? 'Edit Student Record' : 'Add Student'}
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
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(sanitizeCode(e.target.value, 32))}
                    required
                    placeholder="BSSE-24-01"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    maxLength={100}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    maxLength={100}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student Email (Private)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={200}
                    placeholder="student@ptut.edu.pk"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone (Private)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={30}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Phone (Private)
                  </label>
                  <input
                    type="text"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    maxLength={30}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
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
                  {saving ? 'Saving...' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Private Contact Drawer */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {viewingStudent.fullName}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  {viewingStudent.rollNumber} · Semester {viewingStudent.semester} (Section{' '}
                  {viewingStudent.section})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingContact ? (
              <div className="text-xs text-slate-500 py-4">Loading contact record...</div>
            ) : (
              <div className="border-t border-slate-200 pt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Email</span>
                  <span className="font-medium text-slate-900">
                    {viewingContact?.email || 'Not set'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Phone</span>
                  <span className="font-mono text-slate-900">
                    {viewingContact?.phone || 'Not set'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Guardian Phone</span>
                  <span className="font-mono text-slate-900">
                    {viewingContact?.guardianPhone || 'Not set'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
