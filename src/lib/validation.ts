// Validation helpers synchronized verbatim with firebase-blueprint.json & firestore.rules

export const CODE_REGEX = /^[A-Z0-9-]+$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeCode(raw: string, maxLen: number): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, maxLen);
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function validateStudentInput(input: {
  rollNumber: string;
  fullName: string;
  department: string;
  semester: number;
  section: string;
  email: string;
}): string | null {
  const roll = input.rollNumber.trim().toUpperCase();
  if (roll.length < 2 || roll.length > 32 || !CODE_REGEX.test(roll)) {
    return 'Roll number must be 2-32 characters using uppercase letters, digits, or hyphens (e.g. BSSE-24-01).';
  }
  const name = input.fullName.trim();
  if (name.length < 2 || name.length > 100) {
    return 'Student name must be between 2 and 100 characters.';
  }
  const dept = input.department.trim();
  if (dept.length < 2 || dept.length > 100) {
    return 'Department must be between 2 and 100 characters.';
  }
  if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
    return 'Semester must be an integer between 1 and 12.';
  }
  const sec = input.section.trim();
  if (sec.length < 1 || sec.length > 16) {
    return 'Section must be between 1 and 16 characters.';
  }
  if (input.email.trim().length > 200) {
    return 'Email address cannot exceed 200 characters.';
  }
  return null;
}

export function validateTeacherInput(input: {
  employeeCode: string;
  fullName: string;
  department: string;
  specialization: string;
  designation: string;
  email: string;
}): string | null {
  const code = input.employeeCode.trim().toUpperCase();
  if (code.length < 2 || code.length > 32 || !CODE_REGEX.test(code)) {
    return 'Employee code must be 2-32 characters using uppercase letters, digits, or hyphens (e.g. FAC-SE-01).';
  }
  if (input.fullName.trim().length < 2 || input.fullName.trim().length > 100) {
    return 'Full name must be between 2 and 100 characters.';
  }
  if (input.department.trim().length < 2 || input.department.trim().length > 100) {
    return 'Department must be between 2 and 100 characters.';
  }
  if (input.specialization.trim().length < 2 || input.specialization.trim().length > 120) {
    return 'Specialization must be between 2 and 120 characters.';
  }
  if (input.designation.trim().length < 2 || input.designation.trim().length > 80) {
    return 'Designation must be between 2 and 80 characters.';
  }
  if (input.email.trim().length > 200) {
    return 'Email cannot exceed 200 characters.';
  }
  return null;
}

export function validateSubjectInput(input: {
  code: string;
  title: string;
  creditHours: number;
  department: string;
  semester: number;
}): string | null {
  const code = input.code.trim().toUpperCase();
  if (code.length < 2 || code.length > 24 || !CODE_REGEX.test(code)) {
    return 'Subject code must be 2-24 characters using uppercase letters, digits, or hyphens (e.g. SE-301).';
  }
  if (input.title.trim().length < 2 || input.title.trim().length > 120) {
    return 'Subject title must be between 2 and 120 characters.';
  }
  if (!Number.isInteger(input.creditHours) || input.creditHours < 1 || input.creditHours > 6) {
    return 'Credit hours must be an integer between 1 and 6.';
  }
  if (input.department.trim().length < 2 || input.department.trim().length > 100) {
    return 'Department must be between 2 and 100 characters.';
  }
  if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
    return 'Semester must be an integer between 1 and 12.';
  }
  return null;
}

export function validateClassInput(input: {
  sectionName: string;
  subjectId: string;
  teacherId: string;
  room: string;
  startTime: string;
  endTime: string;
  semester: number;
  capacity: number;
}): string | null {
  if (input.sectionName.trim().length < 1 || input.sectionName.trim().length > 40) {
    return 'Section name must be 1-40 characters.';
  }
  if (!input.subjectId || !ID_REGEX.test(input.subjectId)) {
    return 'Please select a valid subject.';
  }
  if (!input.teacherId || !ID_REGEX.test(input.teacherId)) {
    return 'Please select a valid teacher.';
  }
  if (input.room.trim().length < 1 || input.room.trim().length > 40) {
    return 'Room name must be 1-40 characters.';
  }
  if (!TIME_REGEX.test(input.startTime) || !TIME_REGEX.test(input.endTime)) {
    return 'Start and end times must be in HH:MM 24-hour format.';
  }
  if (input.startTime >= input.endTime) {
    return 'End time must be strictly after start time.';
  }
  if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
    return 'Semester must be between 1 and 12.';
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 200) {
    return 'Capacity must be between 1 and 200.';
  }
  return null;
}
