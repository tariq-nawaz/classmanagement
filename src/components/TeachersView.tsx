import { useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Teacher, TeacherPrivate } from '../types/cms';
import {
  getTeacherPrivateContact,
  removeTeacher,
  saveTeacher,
} from '../services/cmsService';
import { sanitizeCode, validateTeacherInput } from '../lib/validation';

interface TeachersViewProps {
  uid: string;
  teachers: Teacher[];
  onRefresh: () => Promise<void>;
}

export function TeachersView({ uid, teachers, onRefresh }: TeachersViewProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Software Engineering Technology');
  const [specialization, setSpecialization] = useState('');
  const [designation, setDesignation] = useState('Lecturer');
  const [status, setStatus] = useState<'active' | 'on_leave'>('active');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [officeRoom, setOfficeRoom] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [viewingTeacher, setViewingTeacher] = useState<Teacher | null>(null);
  const [viewingContact, setViewingContact] = useState<TeacherPrivate | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.employeeCode.toLowerCase().includes(q) ||
        t.fullName.toLowerCase().includes(q) ||
        t.specialization.toLowerCase().includes(q) ||
        t.designation.toLowerCase().includes(q)
    );
  }, [teachers, searchTerm]);

  const openCreate = () => {
    setEditing(null);
    setEmployeeCode('FAC-SE-');
    setFullName('');
    setDepartment('Software Engineering Technology');
    setSpecialization('');
    setDesignation('Lecturer');
    setStatus('active');
    setEmail('');
    setPhone('');
    setOfficeRoom('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = async (teacher: Teacher) => {
    setEditing(teacher);
    setEmployeeCode(teacher.employeeCode);
    setFullName(teacher.fullName);
    setDepartment(teacher.department);
    setSpecialization(teacher.specialization);
    setDesignation(teacher.designation);
    setStatus(teacher.status);
    setEmail('');
    setPhone('');
    setOfficeRoom('');
    setFormError(null);
    setModalOpen(true);

    const contact = await getTeacherPrivateContact(teacher.id);
    if (contact) {
      setEmail(contact.email || '');
      setPhone(contact.phone || '');
      setOfficeRoom(contact.officeRoom || '');
    }
  };

  const openContactDrawer = async (teacher: Teacher) => {
    setViewingTeacher(teacher);
    setViewingContact(null);
    setLoadingContact(true);
    try {
      const contact = await getTeacherPrivateContact(teacher.id);
      setViewingContact(contact);
    } finally {
      setLoadingContact(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const err = validateTeacherInput({
      employeeCode,
      fullName,
      department,
      specialization,
      designation,
      email,
    });
    if (err) {
      setFormError(err);
      return;
    }

    setSaving(true);
    try {
      await saveTeacher(uid, {
        id: editing?.id,
        employeeCode,
        fullName,
        department,
        specialization,
        designation,
        status,
        email,
        phone,
        officeRoom,
      });
      await onRefresh();
      setModalOpen(false);
    } catch (saveErr) {
      setFormError(saveErr instanceof Error ? saveErr.message : 'Failed to save teacher.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (teacher: Teacher) => {
    await removeTeacher(teacher.id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search faculty code, name, specialization..."
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 w-72"
          />
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Faculty
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">No faculty records found.</p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Add First Faculty Member
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Specialization</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 tabular-nums">
                      {teacher.employeeCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{teacher.fullName}</div>
                      <div className="text-xs text-slate-500">{teacher.department}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{teacher.designation}</td>
                    <td className="py-3 px-4 text-slate-600">{teacher.specialization}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 capitalize">
                      {teacher.status.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openContactDrawer(teacher)}
                          className="p-1.5 text-slate-500 hover:text-teal-700 cursor-pointer"
                          title="View private contact"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(teacher)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                          title="Edit teacher"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(teacher)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="Delete teacher"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editing ? 'Edit Faculty Member' : 'Add Faculty Member'}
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
                    Employee Code
                  </label>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(sanitizeCode(e.target.value, 32))}
                    required
                    placeholder="FAC-SE-01"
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
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    maxLength={80}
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
                    onChange={(e) => setStatus(e.target.value as 'active' | 'on_leave')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                  </select>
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Specialization
                  </label>
                  <input
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    maxLength={120}
                    required
                    placeholder="Database Management Systems"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (Private)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={200}
                    placeholder="faculty@ptut.edu.pk"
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Office Room (Private)
                  </label>
                  <input
                    type="text"
                    value={officeRoom}
                    onChange={(e) => setOfficeRoom(e.target.value)}
                    maxLength={60}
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
                  {saving ? 'Saving...' : 'Save Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingTeacher && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {viewingTeacher.fullName}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  {viewingTeacher.employeeCode} · {viewingTeacher.designation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingTeacher(null)}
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
                  <span className="text-slate-500">Office Room</span>
                  <span className="text-slate-900">
                    {viewingContact?.officeRoom || 'Not set'}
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
