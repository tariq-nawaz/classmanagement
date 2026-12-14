import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'teacher' | 'student';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  department: string;
  rollNumber?: string;
  linkedStudentId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserWithEmail extends UserProfile {
  email?: string;
  isGrantedAdmin?: boolean;
}

export interface Teacher {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  specialization: string;
  designation: string;
  status: 'active' | 'on_leave';
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherPrivate {
  email: string;
  phone?: string;
  officeRoom?: string;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  rollNumber: string;
  fullName: string;
  department: string;
  semester: number;
  section: string;
  status: 'active' | 'inactive';
  studentUid?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentPrivate {
  email: string;
  phone?: string;
  guardianPhone?: string;
  updatedAt?: Timestamp;
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  creditHours: number;
  department: string;
  semester: number;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export interface ClassSession {
  id: string;
  sectionName: string;
  subjectId: string;
  subjectCode: string;
  subjectTitle: string;
  teacherId: string;
  teacherName: string;
  room: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  semester: number;
  capacity: number;
  status: 'scheduled' | 'completed' | 'cancelled';
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Enrollment {
  id: string;
  studentId: string;
  rollNumber: string;
  studentName: string;
  enrolledBy: string;
  enrolledAt?: Timestamp;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  subjectCode: string;
  subjectTitle: string;
  sectionName: string;
  date: string;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  totalMarked: number;
  status: 'open' | 'finalized';
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  rollNumber: string;
  studentName: string;
  status: 'present' | 'absent' | 'late';
  remarks?: string;
  markedBy: string;
  markedAt?: Timestamp;
}

export interface StudentEnrollmentView {
  id: string;
  classId: string;
  studentId: string;
  studentUid: string;
  rollNumber: string;
  subjectCode: string;
  subjectTitle: string;
  sectionName: string;
  teacherName: string;
  room: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  semester: number;
  ownerId: string;
}

export interface StudentAttendanceView {
  id: string;
  sessionId: string;
  classId: string;
  studentId: string;
  studentUid: string;
  rollNumber: string;
  subjectCode: string;
  subjectTitle: string;
  sectionName: string;
  date: string;
  status: 'present' | 'absent' | 'late';
  remarks?: string;
  ownerId: string;
}

export interface ScheduleConflict {
  id: string;
  type: 'teacher' | 'room';
  dayOfWeek: DayOfWeek;
  resourceName: string;
  classA: ClassSession;
  classB: ClassSession;
}

export interface CopilotResponse {
  summary: string;
  highlights: string[];
  recommendedActions: string[];
}

export type ActiveTab =
  | 'overview'
  | 'schedule'
  | 'attendance'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'reports'
  | 'access';
