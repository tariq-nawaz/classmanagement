import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeCode, sanitizeText } from '../lib/validation';
import type {
  AttendanceRecord,
  AttendanceSession,
  ClassSession,
  DayOfWeek,
  Enrollment,
  ScheduleConflict,
  Student,
  StudentAttendanceView,
  StudentEnrollmentView,
  StudentPrivate,
  Subject,
  Teacher,
  TeacherPrivate,
  UserProfile,
  UserRole,
  UserWithEmail,
} from '../types/cms';

export const BOOTSTRAP_ADMIN_EMAIL = 'tariqmukhtarw2@gmail.com';

function reportSnapshotError(
  err: unknown,
  op: OperationType,
  path: string,
  onError: (message: string) => void
) {
  try {
    handleFirestoreError(err, op, path);
  } catch (formatted) {
    onError(formatted instanceof Error ? formatted.message : String(formatted));
  }
}

export async function ensureUserProfile(user: User): Promise<{
  profile: UserProfile;
  isAdmin: boolean;
}> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const adminPath = `admins/${uid}`;

  let hasAdminDoc = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    hasAdminDoc = adminSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, adminPath);
  }

  const isBootstrappedAdmin =
    user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;
  const isAdmin = isBootstrappedAdmin || hasAdminDoc;

  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (profileSnap.exists()) {
    const data = profileSnap.data() as UserProfile;

    // Never honor stale 'admin' role on non-admin accounts; normalize to student.
    // Preserve admin-assigned 'teacher' or 'student' roles from Firestore.
    if (!isAdmin && data.role === 'admin') {
      try {
        await updateDoc(doc(db, 'users', uid), {
          role: 'student',
          updatedAt: serverTimestamp(),
        });
        return {
          profile: { ...data, role: 'student' },
          isAdmin: false,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }

    if (isAdmin && data.role !== 'admin') {
      try {
        await updateDoc(doc(db, 'users', uid), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        return {
          profile: { ...data, role: 'admin' },
          isAdmin: true,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }

    return {
      profile: data,
      isAdmin,
    };
  }

  const rawName = (user.displayName || user.email?.split('@')[0] || 'Student User').trim();
  const displayName = (rawName.length >= 2 ? rawName : 'Student User').slice(0, 100);
  const assignedRole: UserRole = isAdmin ? 'admin' : 'student';

  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName,
      role: assignedRole,
      department: 'Software Engineering Technology',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath);
  }

  const privatePath = `users/${uid}/private/info`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      email: (user.email || 'user@ptut.edu.pk').slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, privatePath);
  }

  return {
    profile: {
      uid,
      displayName,
      role: assignedRole,
      department: 'Software Engineering Technology',
    },
    isAdmin,
  };
}

export async function updateSelfStudentInfo(
  uid: string,
  payload: { displayName: string; rollNumber: string; department: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeText(payload.displayName, 100),
      rollNumber: payload.rollNumber ? sanitizeCode(payload.rollNumber, 32) : '',
      department: sanitizeText(payload.department, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadWorkspaceData(uid: string, isAdmin: boolean) {
  const buildQuery = (colName: string) =>
    isAdmin
      ? query(collection(db, colName), limit(200))
      : query(collection(db, colName), where('ownerId', '==', uid), limit(200));

  const [teachersSnap, studentsSnap, subjectsSnap, classesSnap, attendanceSnap] =
    await Promise.all([
      getDocs(buildQuery('teachers')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'teachers')
      ),
      getDocs(buildQuery('students')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'students')
      ),
      getDocs(buildQuery('subjects')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'subjects')
      ),
      getDocs(buildQuery('classes')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'classes')
      ),
      getDocs(buildQuery('attendance')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'attendance')
      ),
    ]);

  const teachers: Teacher[] = teachersSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Teacher, 'id'>),
  }));

  const students: Student[] = studentsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Student, 'id'>),
  }));

  const subjects: Subject[] = subjectsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Subject, 'id'>),
  }));

  const classes: ClassSession[] = classesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ClassSession, 'id'>),
  }));

  const attendanceSessions: AttendanceSession[] = attendanceSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<AttendanceSession, 'id'>),
  }));

  return { teachers, students, subjects, classes, attendanceSessions };
}

export async function loadStudentPortalData(uid: string) {
  const [linkedStudentsSnap, enrollmentsSnap, attendanceSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'students'), where('studentUid', '==', uid), limit(10))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'students')),
    getDocs(
      query(collection(db, 'student_enrollments'), where('studentUid', '==', uid), limit(100))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'student_enrollments')),
    getDocs(
      query(collection(db, 'student_attendance'), where('studentUid', '==', uid), limit(200))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'student_attendance')),
  ]);

  const linkedStudent: Student | null = linkedStudentsSnap.docs[0]
    ? {
        id: linkedStudentsSnap.docs[0].id,
        ...(linkedStudentsSnap.docs[0].data() as Omit<Student, 'id'>),
      }
    : null;

  const enrollments: StudentEnrollmentView[] = enrollmentsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<StudentEnrollmentView, 'id'>),
  }));

  const attendance: StudentAttendanceView[] = attendanceSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<StudentAttendanceView, 'id'>),
  }));

  return { linkedStudent, enrollments, attendance };
}

// ---------------------------------------------------------
// Real-Time Live Sync Listeners (onSnapshot)
// ---------------------------------------------------------
export function subscribeUserAccess(
  user: User,
  onProfile: (profile: UserProfile) => void,
  onAdminFlag: (isAdmin: boolean) => void,
  onError: (message: string) => void
): Unsubscribe {
  const isBootstrappedAdmin =
    user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;

  const unsubProfile = onSnapshot(
    doc(db, 'users', user.uid),
    (snap) => {
      if (snap.exists()) {
        onProfile(snap.data() as UserProfile);
      }
    },
    (err) => reportSnapshotError(err, OperationType.GET, `users/${user.uid}`, onError)
  );

  const unsubAdmin = onSnapshot(
    doc(db, 'admins', user.uid),
    (snap) => {
      onAdminFlag(isBootstrappedAdmin || snap.exists());
    },
    (err) => reportSnapshotError(err, OperationType.GET, `admins/${user.uid}`, onError)
  );

  return () => {
    unsubProfile();
    unsubAdmin();
  };
}

export function subscribeStaffWorkspace(
  uid: string,
  isAdmin: boolean,
  handlers: {
    onTeachers: (items: Teacher[]) => void;
    onStudents: (items: Student[]) => void;
    onSubjects: (items: Subject[]) => void;
    onClasses: (items: ClassSession[]) => void;
    onAttendance: (items: AttendanceSession[]) => void;
    onError: (message: string) => void;
  }
): Unsubscribe {
  const buildQuery = (colName: string) =>
    isAdmin
      ? query(collection(db, colName), limit(200))
      : query(collection(db, colName), where('ownerId', '==', uid), limit(200));

  const unsubs = [
    onSnapshot(
      buildQuery('teachers'),
      (snap) =>
        handlers.onTeachers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Teacher, 'id'>) }))
        ),
      (err) => reportSnapshotError(err, OperationType.LIST, 'teachers', handlers.onError)
    ),
    onSnapshot(
      buildQuery('students'),
      (snap) =>
        handlers.onStudents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
        ),
      (err) => reportSnapshotError(err, OperationType.LIST, 'students', handlers.onError)
    ),
    onSnapshot(
      buildQuery('subjects'),
      (snap) =>
        handlers.onSubjects(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }))
        ),
      (err) => reportSnapshotError(err, OperationType.LIST, 'subjects', handlers.onError)
    ),
    onSnapshot(
      buildQuery('classes'),
      (snap) =>
        handlers.onClasses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassSession, 'id'>) }))
        ),
      (err) => reportSnapshotError(err, OperationType.LIST, 'classes', handlers.onError)
    ),
    onSnapshot(
      buildQuery('attendance'),
      (snap) =>
        handlers.onAttendance(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceSession, 'id'>) }))
        ),
      (err) => reportSnapshotError(err, OperationType.LIST, 'attendance', handlers.onError)
    ),
  ];

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeAdminUsers(
  onUsers: (users: UserWithEmail[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  let latestProfiles: UserProfile[] = [];
  let latestAdminIds = new Set<string>();
  const emailCache = new Map<string, string>();
  let active = true;

  const emit = async () => {
    const missingIds = latestProfiles.map((p) => p.uid).filter((id) => !emailCache.has(id));
    if (missingIds.length > 0) {
      await Promise.all(
        missingIds.map(async (uid) => {
          try {
            const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
            const email = privSnap.exists()
              ? (privSnap.data() as { email?: string }).email || ''
              : '';
            emailCache.set(uid, email);
          } catch {
            emailCache.set(uid, '');
          }
        })
      );
    }
    if (!active) return;

    const enriched: UserWithEmail[] = latestProfiles.map((u) => {
      const email = emailCache.get(u.uid) || '';
      return {
        ...u,
        email,
        isGrantedAdmin: latestAdminIds.has(u.uid) || email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL,
      };
    });
    onUsers(enriched);
  };

  const unsubUsers = onSnapshot(
    query(collection(db, 'users'), limit(200)),
    (snap) => {
      latestProfiles = snap.docs.map((d) => d.data() as UserProfile);
      void emit();
    },
    (err) => reportSnapshotError(err, OperationType.LIST, 'users', onError)
  );

  const unsubAdmins = onSnapshot(
    query(collection(db, 'admins'), limit(100)),
    (snap) => {
      latestAdminIds = new Set(snap.docs.map((d) => d.id));
      void emit();
    },
    (err) => reportSnapshotError(err, OperationType.LIST, 'admins', onError)
  );

  return () => {
    active = false;
    unsubUsers();
    unsubAdmins();
  };
}

export function subscribeStudentPortalData(
  uid: string,
  handlers: {
    onStudent: (student: Student | null) => void;
    onEnrollments: (items: StudentEnrollmentView[]) => void;
    onAttendance: (items: StudentAttendanceView[]) => void;
    onError: (message: string) => void;
  }
): Unsubscribe {
  const unsubs = [
    onSnapshot(
      query(collection(db, 'students'), where('studentUid', '==', uid), limit(10)),
      (snap) => {
        const first = snap.docs[0];
        handlers.onStudent(
          first ? { id: first.id, ...(first.data() as Omit<Student, 'id'>) } : null
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, 'students', handlers.onError)
    ),
    onSnapshot(
      query(collection(db, 'student_enrollments'), where('studentUid', '==', uid), limit(100)),
      (snap) => {
        handlers.onEnrollments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StudentEnrollmentView, 'id'>),
          }))
        );
      },
      (err) =>
        reportSnapshotError(err, OperationType.LIST, 'student_enrollments', handlers.onError)
    ),
    onSnapshot(
      query(collection(db, 'student_attendance'), where('studentUid', '==', uid), limit(200)),
      (snap) => {
        handlers.onAttendance(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StudentAttendanceView, 'id'>),
          }))
        );
      },
      (err) =>
        reportSnapshotError(err, OperationType.LIST, 'student_attendance', handlers.onError)
    ),
  ];

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeClassEnrollments(
  classId: string,
  onEnrollments: (items: Enrollment[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'classes', classId, 'enrollments'), limit(200)),
    (snap) => {
      onEnrollments(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
      );
    },
    (err) =>
      reportSnapshotError(err, OperationType.LIST, `classes/${classId}/enrollments`, onError)
  );
}

// ---------------------------------------------------------
// Admin Access & Role Management
// ---------------------------------------------------------
export async function loadAllUsersForAdmin(): Promise<UserWithEmail[]> {
  try {
    const [usersSnap, adminsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'admins'), limit(100))),
    ]);

    const adminIds = new Set(adminsSnap.docs.map((d) => d.id));
    const users = usersSnap.docs.map((d) => d.data() as UserProfile);

    const enriched = await Promise.all(
      users.map(async (u) => {
        let email = '';
        try {
          const privSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'info'));
          if (privSnap.exists()) {
            email = (privSnap.data() as { email?: string }).email || '';
          }
        } catch {
          // Ignore missing private info
        }
        return {
          ...u,
          email,
          isGrantedAdmin: adminIds.has(u.uid) || email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL,
        };
      })
    );

    return enriched;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateUserRole(
  adminUid: string,
  targetUser: UserWithEmail,
  newRole: UserRole
): Promise<void> {
  const userPath = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });

    if (newRole === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: (targetUser.email || 'admin@ptut.edu.pk').slice(0, 200),
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (targetUser.email?.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL) {
      try {
        await deleteDoc(doc(db, 'admins', targetUser.uid));
      } catch {
        // Ignore if not present
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function linkStudentToUserAccount(
  student: Student,
  targetUserUid: string
): Promise<void> {
  const path = `students/${student.id}`;
  const prevUid = student.studentUid || '';
  try {
    await updateDoc(doc(db, 'students', student.id), {
      studentUid: targetUserUid,
      updatedAt: serverTimestamp(),
    });

    if (prevUid && prevUid !== targetUserUid) {
      try {
        await updateDoc(doc(db, 'users', prevUid), {
          linkedStudentId: '',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if previous user doc no longer exists
      }
    }

    if (targetUserUid) {
      await updateDoc(doc(db, 'users', targetUserUid), {
        linkedStudentId: student.id,
        rollNumber: student.rollNumber,
        updatedAt: serverTimestamp(),
      });
    }

    // Sync studentUid across student_enrollments and student_attendance projections
    const [enrSnap, attSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'student_enrollments'), where('studentId', '==', student.id), limit(100))
      ),
      getDocs(
        query(collection(db, 'student_attendance'), where('studentId', '==', student.id), limit(200))
      ),
    ]);

    const batch = writeBatch(db);
    let hasWrites = false;
    enrSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        studentUid: targetUserUid,
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    });
    attSnap.docs.forEach((d) => {
      batch.update(d.ref, {
        studentUid: targetUserUid,
        markedAt: serverTimestamp(),
      });
      hasWrites = true;
    });
    if (hasWrites) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createAndLinkStudentFromUser(
  adminUid: string,
  targetUser: UserWithEmail,
  details: {
    rollNumber: string;
    semester: number;
    section: string;
    department?: string;
  }
): Promise<string> {
  const rollNumber = sanitizeCode(details.rollNumber, 32);
  const fullName = sanitizeText(targetUser.displayName, 100);
  const department = sanitizeText(
    details.department || targetUser.department || 'Software Engineering Technology',
    100
  );
  const section = sanitizeText(details.section || 'A', 16);
  const email = sanitizeText(
    targetUser.email || `${rollNumber.toLowerCase()}@student.ptut.edu.pk`,
    200
  );

  const studentId = await saveStudent(adminUid, {
    rollNumber,
    fullName,
    department,
    semester: details.semester,
    section,
    status: 'active',
    studentUid: targetUser.uid,
    email,
  });

  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      linkedStudentId: studentId,
      rollNumber,
      department,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }

  return studentId;
}

export async function createTeacherFromUser(
  adminUid: string,
  targetUser: UserWithEmail,
  details: {
    employeeCode: string;
    designation: string;
    specialization: string;
    department?: string;
  }
): Promise<string> {
  return saveTeacher(adminUid, {
    employeeCode: details.employeeCode,
    fullName: targetUser.displayName,
    department: details.department || targetUser.department || 'Software Engineering Technology',
    specialization: details.specialization || 'Software Engineering',
    designation: details.designation || 'Lecturer',
    status: 'active',
    email: targetUser.email || `${sanitizeCode(details.employeeCode, 32).toLowerCase()}@ptut.edu.pk`,
  });
}

// ---------------------------------------------------------
// Students
// ---------------------------------------------------------
export async function saveStudent(
  uid: string,
  payload: {
    id?: string;
    rollNumber: string;
    fullName: string;
    department: string;
    semester: number;
    section: string;
    status: 'active' | 'inactive';
    studentUid?: string;
    email: string;
    phone?: string;
    guardianPhone?: string;
  }
): Promise<string> {
  const rollNumber = sanitizeCode(payload.rollNumber, 32);
  const fullName = sanitizeText(payload.fullName, 100);
  const department = sanitizeText(payload.department, 100);
  const section = sanitizeText(payload.section, 16);
  const email = sanitizeText(payload.email || `${rollNumber.toLowerCase()}@student.ptut.edu.pk`, 200);
  const phone = sanitizeText(payload.phone || '', 30);
  const guardianPhone = sanitizeText(payload.guardianPhone || '', 30);
  const studentUid = sanitizeText(payload.studentUid || '', 128);

  if (payload.id) {
    const studentPath = `students/${payload.id}`;
    try {
      await updateDoc(doc(db, 'students', payload.id), {
        rollNumber,
        fullName,
        department,
        semester: payload.semester,
        section,
        status: payload.status,
        studentUid,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'students', payload.id, 'private', 'contact'),
        {
          email,
          phone,
          guardianPhone,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return payload.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, studentPath);
    }
  } else {
    const newRef = doc(collection(db, 'students'));
    const studentPath = `students/${newRef.id}`;
    try {
      await setDoc(newRef, {
        rollNumber,
        fullName,
        department,
        semester: payload.semester,
        section,
        status: payload.status,
        studentUid,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'students', newRef.id, 'private', 'contact'), {
        email,
        phone,
        guardianPhone,
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, studentPath);
    }
  }
}

export async function getStudentPrivateContact(studentId: string): Promise<StudentPrivate | null> {
  const path = `students/${studentId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'students', studentId, 'private', 'contact'));
    return snap.exists() ? (snap.data() as StudentPrivate) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function removeStudent(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    try {
      await deleteDoc(doc(db, 'students', studentId, 'private', 'contact'));
    } catch {
      // Ignore missing private doc
    }
    await deleteDoc(doc(db, 'students', studentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Teachers
// ---------------------------------------------------------
export async function saveTeacher(
  uid: string,
  payload: {
    id?: string;
    employeeCode: string;
    fullName: string;
    department: string;
    specialization: string;
    designation: string;
    status: 'active' | 'on_leave';
    email: string;
    phone?: string;
    officeRoom?: string;
  }
): Promise<string> {
  const employeeCode = sanitizeCode(payload.employeeCode, 32);
  const fullName = sanitizeText(payload.fullName, 100);
  const department = sanitizeText(payload.department, 100);
  const specialization = sanitizeText(payload.specialization, 120);
  const designation = sanitizeText(payload.designation, 80);
  const email = sanitizeText(payload.email || `${employeeCode.toLowerCase()}@ptut.edu.pk`, 200);
  const phone = sanitizeText(payload.phone || '', 30);
  const officeRoom = sanitizeText(payload.officeRoom || '', 60);

  if (payload.id) {
    const path = `teachers/${payload.id}`;
    try {
      await updateDoc(doc(db, 'teachers', payload.id), {
        employeeCode,
        fullName,
        department,
        specialization,
        designation,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'teachers', payload.id, 'private', 'contact'),
        {
          email,
          phone,
          officeRoom,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return payload.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    const newRef = doc(collection(db, 'teachers'));
    const path = `teachers/${newRef.id}`;
    try {
      await setDoc(newRef, {
        employeeCode,
        fullName,
        department,
        specialization,
        designation,
        status: payload.status,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'teachers', newRef.id, 'private', 'contact'), {
        email,
        phone,
        officeRoom,
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function getTeacherPrivateContact(teacherId: string): Promise<TeacherPrivate | null> {
  const path = `teachers/${teacherId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'teachers', teacherId, 'private', 'contact'));
    return snap.exists() ? (snap.data() as TeacherPrivate) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function removeTeacher(teacherId: string): Promise<void> {
  const path = `teachers/${teacherId}`;
  try {
    try {
      await deleteDoc(doc(db, 'teachers', teacherId, 'private', 'contact'));
    } catch {
      // Ignore missing private doc
    }
    await deleteDoc(doc(db, 'teachers', teacherId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Subjects
// ---------------------------------------------------------
export async function saveSubject(
  uid: string,
  payload: {
    id?: string;
    code: string;
    title: string;
    creditHours: number;
    department: string;
    semester: number;
  }
): Promise<string> {
  const code = sanitizeCode(payload.code, 24);
  const title = sanitizeText(payload.title, 120);
  const department = sanitizeText(payload.department, 100);

  if (payload.id) {
    const path = `subjects/${payload.id}`;
    try {
      await updateDoc(doc(db, 'subjects', payload.id), {
        code,
        title,
        creditHours: payload.creditHours,
        department,
        semester: payload.semester,
        updatedAt: serverTimestamp(),
      });
      return payload.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    const newRef = doc(collection(db, 'subjects'));
    const path = `subjects/${newRef.id}`;
    try {
      await setDoc(newRef, {
        code,
        title,
        creditHours: payload.creditHours,
        department,
        semester: payload.semester,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function removeSubject(subjectId: string): Promise<void> {
  const path = `subjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Classes & Enrollments
// ---------------------------------------------------------
export async function saveClassSession(
  uid: string,
  payload: {
    id?: string;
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
  }
): Promise<string> {
  const data = {
    sectionName: sanitizeText(payload.sectionName, 40),
    subjectId: payload.subjectId,
    subjectCode: sanitizeCode(payload.subjectCode, 24),
    subjectTitle: sanitizeText(payload.subjectTitle, 120),
    teacherId: payload.teacherId,
    teacherName: sanitizeText(payload.teacherName, 100),
    room: sanitizeText(payload.room, 40),
    dayOfWeek: payload.dayOfWeek,
    startTime: payload.startTime,
    endTime: payload.endTime,
    semester: payload.semester,
    capacity: payload.capacity,
    status: payload.status,
  };

  if (payload.id) {
    const path = `classes/${payload.id}`;
    try {
      await updateDoc(doc(db, 'classes', payload.id), {
        ...data,
        updatedAt: serverTimestamp(),
      });

      // Keep student_enrollments projection synced when class schedule/room/teacher changes
      try {
        const enrSnap = await getDocs(
          query(collection(db, 'student_enrollments'), where('classId', '==', payload.id), limit(200))
        );
        if (!enrSnap.empty) {
          const batch = writeBatch(db);
          enrSnap.docs.forEach((d) => {
            batch.update(d.ref, {
              subjectCode: data.subjectCode,
              subjectTitle: data.subjectTitle,
              sectionName: data.sectionName,
              teacherName: data.teacherName,
              room: data.room,
              dayOfWeek: data.dayOfWeek,
              startTime: data.startTime,
              endTime: data.endTime,
              semester: data.semester,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }
      } catch {
        // Non-blocking if no enrollments exist
      }

      return payload.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    const newRef = doc(collection(db, 'classes'));
    const path = `classes/${newRef.id}`;
    try {
      await setDoc(newRef, {
        ...data,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function removeClassSession(classId: string): Promise<void> {
  const path = `classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadClassEnrollments(classId: string): Promise<Enrollment[]> {
  const path = `classes/${classId}/enrollments`;
  try {
    const snap = await getDocs(query(collection(db, 'classes', classId, 'enrollments'), limit(200)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Enrollment, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function enrollStudentInClass(
  uid: string,
  cls: ClassSession,
  student: Student
): Promise<void> {
  const path = `classes/${cls.id}/enrollments/${student.id}`;
  try {
    await setDoc(doc(db, 'classes', cls.id, 'enrollments', student.id), {
      studentId: student.id,
      rollNumber: sanitizeCode(student.rollNumber, 32),
      studentName: sanitizeText(student.fullName, 100),
      enrolledBy: uid,
      enrolledAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'student_enrollments', `${cls.id}_${student.id}`), {
      classId: cls.id,
      studentId: student.id,
      studentUid: student.studentUid || '',
      rollNumber: sanitizeCode(student.rollNumber, 32),
      subjectCode: sanitizeCode(cls.subjectCode, 24),
      subjectTitle: sanitizeText(cls.subjectTitle, 120),
      sectionName: sanitizeText(cls.sectionName, 40),
      teacherName: sanitizeText(cls.teacherName, 100),
      room: sanitizeText(cls.room, 40),
      dayOfWeek: cls.dayOfWeek,
      startTime: cls.startTime,
      endTime: cls.endTime,
      semester: cls.semester,
      ownerId: cls.ownerId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function unenrollStudentFromClass(classId: string, studentId: string): Promise<void> {
  const path = `classes/${classId}/enrollments/${studentId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId, 'enrollments', studentId));
    try {
      await deleteDoc(doc(db, 'student_enrollments', `${classId}_${studentId}`));
    } catch {
      // Ignore missing projection
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Attendance
// ---------------------------------------------------------
export async function loadAttendanceRecords(sessionId: string): Promise<AttendanceRecord[]> {
  const path = `attendance/${sessionId}/records`;
  try {
    const snap = await getDocs(
      query(collection(db, 'attendance', sessionId, 'records'), limit(300))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AttendanceRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAttendanceSessionWithRecords(
  uid: string,
  cls: ClassSession,
  date: string,
  entries: Array<{
    studentId: string;
    studentUid?: string;
    rollNumber: string;
    studentName: string;
    status: 'present' | 'absent' | 'late';
    remarks?: string;
  }>,
  finalize: boolean
): Promise<string> {
  const sessionId = `${cls.id}_${date}`;
  const sessionPath = `attendance/${sessionId}`;

  const presentCount = entries.filter((e) => e.status === 'present').length;
  const absentCount = entries.filter((e) => e.status === 'absent').length;
  const lateCount = entries.filter((e) => e.status === 'late').length;
  const totalMarked = entries.length;
  const nextStatus = finalize ? 'finalized' : 'open';

  try {
    const existingSnap = await getDoc(doc(db, 'attendance', sessionId));
    if (!existingSnap.exists()) {
      await setDoc(doc(db, 'attendance', sessionId), {
        classId: cls.id,
        subjectCode: sanitizeCode(cls.subjectCode, 24),
        subjectTitle: sanitizeText(cls.subjectTitle, 120),
        sectionName: sanitizeText(cls.sectionName, 40),
        date,
        presentCount,
        absentCount,
        lateCount,
        totalMarked,
        status: nextStatus,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'attendance', sessionId), {
        presentCount,
        absentCount,
        lateCount,
        totalMarked,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }

    const batch = writeBatch(db);
    for (const entry of entries) {
      const recRef = doc(db, 'attendance', sessionId, 'records', entry.studentId);
      batch.set(recRef, {
        studentId: entry.studentId,
        rollNumber: sanitizeCode(entry.rollNumber, 32),
        studentName: sanitizeText(entry.studentName, 100),
        status: entry.status,
        remarks: sanitizeText(entry.remarks || '', 200),
        markedBy: uid,
        markedAt: serverTimestamp(),
      });

      const projRef = doc(db, 'student_attendance', `${sessionId}_${entry.studentId}`);
      batch.set(projRef, {
        sessionId,
        classId: cls.id,
        studentId: entry.studentId,
        studentUid: entry.studentUid || '',
        rollNumber: sanitizeCode(entry.rollNumber, 32),
        subjectCode: sanitizeCode(cls.subjectCode, 24),
        subjectTitle: sanitizeText(cls.subjectTitle, 120),
        sectionName: sanitizeText(cls.sectionName, 40),
        date,
        status: entry.status,
        remarks: sanitizeText(entry.remarks || '', 200),
        ownerId: cls.ownerId,
        markedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return sessionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, sessionPath);
  }
}

// ---------------------------------------------------------
// Conflict Detection
// ---------------------------------------------------------
export function detectScheduleConflicts(classes: ClassSession[]): ScheduleConflict[] {
  const active = classes.filter((c) => c.status !== 'cancelled');
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.dayOfWeek !== b.dayOfWeek) continue;
      const overlaps = a.startTime < b.endTime && b.startTime < a.endTime;
      if (!overlaps) continue;

      if (a.teacherId === b.teacherId) {
        conflicts.push({
          id: `teacher_${a.id}_${b.id}`,
          type: 'teacher',
          dayOfWeek: a.dayOfWeek,
          resourceName: a.teacherName,
          classA: a,
          classB: b,
        });
      }

      if (a.room.trim().toLowerCase() === b.room.trim().toLowerCase()) {
        conflicts.push({
          id: `room_${a.id}_${b.id}`,
          type: 'room',
          dayOfWeek: a.dayOfWeek,
          resourceName: a.room,
          classA: a,
          classB: b,
        });
      }
    }
  }
  return conflicts;
}

// ---------------------------------------------------------
// Guarded PTUT Sample Data Loader (Explicit User Action Only)
// ---------------------------------------------------------
export async function seedPtutSampleData(uid: string): Promise<void> {
  const batch1 = writeBatch(db);

  const t1 = doc(collection(db, 'teachers'));
  const t2 = doc(collection(db, 'teachers'));
  const t3 = doc(collection(db, 'teachers'));

  const s1 = doc(collection(db, 'subjects'));
  const s2 = doc(collection(db, 'subjects'));
  const s3 = doc(collection(db, 'subjects'));
  const s4 = doc(collection(db, 'subjects'));

  const st1 = doc(collection(db, 'students'));
  const st2 = doc(collection(db, 'students'));
  const st3 = doc(collection(db, 'students'));
  const st4 = doc(collection(db, 'students'));
  const st5 = doc(collection(db, 'students'));
  const st6 = doc(collection(db, 'students'));

  batch1.set(t1, {
    employeeCode: 'FAC-SE-01',
    fullName: 'Dr. Zaigham Mushtaq',
    department: 'Software Engineering Technology',
    specialization: 'AI Systems & Software Architecture',
    designation: 'Assistant Professor',
    status: 'active',
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(t2, {
    employeeCode: 'FAC-SE-02',
    fullName: 'Engr. Ayesha Tariq',
    department: 'Software Engineering Technology',
    specialization: 'Database Management Systems',
    designation: 'Lecturer',
    status: 'active',
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(t3, {
    employeeCode: 'FAC-SE-03',
    fullName: 'Engr. Bilal Mahmood',
    department: 'Software Engineering Technology',
    specialization: 'Web Engineering & Cloud Computing',
    designation: 'Lecturer',
    status: 'active',
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch1.set(s1, {
    code: 'SE-301',
    title: 'Project 1 (Lab)',
    creditHours: 3,
    department: 'Software Engineering Technology',
    semester: 5,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(s2, {
    code: 'SE-302',
    title: 'Database Management Systems',
    creditHours: 4,
    department: 'Software Engineering Technology',
    semester: 5,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(s3, {
    code: 'SE-303',
    title: 'Software Requirements Engineering',
    creditHours: 3,
    department: 'Software Engineering Technology',
    semester: 5,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(s4, {
    code: 'SE-304',
    title: 'Web Technologies & Frameworks',
    creditHours: 3,
    department: 'Software Engineering Technology',
    semester: 5,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const sampleStudents = [
    { ref: st1, roll: 'BSSE-24-01', name: 'Hamza Tariq', sec: 'A' },
    { ref: st2, roll: 'BSSE-24-02', name: 'Zainab Fatima', sec: 'A' },
    { ref: st3, roll: 'BSSE-24-03', name: 'Usman Ghani', sec: 'A' },
    { ref: st4, roll: 'BSSE-24-04', name: 'Hira Nawaz', sec: 'A' },
    { ref: st5, roll: 'BSSE-24-05', name: 'Saad Abdullah', sec: 'B' },
    { ref: st6, roll: 'BSSE-24-06', name: 'Mariam Asif', sec: 'B' },
  ];

  for (const stu of sampleStudents) {
    batch1.set(stu.ref, {
      rollNumber: stu.roll,
      fullName: stu.name,
      department: 'Software Engineering Technology',
      semester: 5,
      section: stu.sec,
      status: 'active',
      studentUid: '',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch1.commit();

    const batch2 = writeBatch(db);
    batch2.set(doc(db, 'teachers', t1.id, 'private', 'contact'), {
      email: 'zaigham.mushtaq@ptut.edu.pk',
      phone: '+92-42-9901-101',
      officeRoom: 'Block B - Room 204',
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'teachers', t2.id, 'private', 'contact'), {
      email: 'ayesha.tariq@ptut.edu.pk',
      phone: '+92-42-9901-102',
      officeRoom: 'Block B - Room 208',
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'teachers', t3.id, 'private', 'contact'), {
      email: 'bilal.mahmood@ptut.edu.pk',
      phone: '+92-42-9901-103',
      officeRoom: 'Block C - Lab 102',
      updatedAt: serverTimestamp(),
    });

    for (const stu of sampleStudents) {
      batch2.set(doc(db, 'students', stu.ref.id, 'private', 'contact'), {
        email: `${stu.roll.toLowerCase()}@student.ptut.edu.pk`,
        phone: '+92-300-0000000',
        guardianPhone: '+92-321-0000000',
        updatedAt: serverTimestamp(),
      });
    }

    const c1 = doc(collection(db, 'classes'));
    const c2 = doc(collection(db, 'classes'));
    const c3 = doc(collection(db, 'classes'));
    const c4 = doc(collection(db, 'classes'));

    batch2.set(c1, {
      sectionName: 'BSSE-5A',
      subjectId: s1.id,
      subjectCode: 'SE-301',
      subjectTitle: 'Project 1 (Lab)',
      teacherId: t1.id,
      teacherName: 'Dr. Zaigham Mushtaq',
      room: 'SE Lab 01',
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '11:00',
      semester: 5,
      capacity: 45,
      status: 'scheduled',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(c2, {
      sectionName: 'BSSE-5A',
      subjectId: s2.id,
      subjectCode: 'SE-302',
      subjectTitle: 'Database Management Systems',
      teacherId: t2.id,
      teacherName: 'Engr. Ayesha Tariq',
      room: 'Lecture Hall 203',
      dayOfWeek: 'Tuesday',
      startTime: '10:00',
      endTime: '11:30',
      semester: 5,
      capacity: 50,
      status: 'scheduled',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(c3, {
      sectionName: 'BSSE-5A',
      subjectId: s4.id,
      subjectCode: 'SE-304',
      subjectTitle: 'Web Technologies & Frameworks',
      teacherId: t3.id,
      teacherName: 'Engr. Bilal Mahmood',
      room: 'SE Lab 02',
      dayOfWeek: 'Wednesday',
      startTime: '11:30',
      endTime: '13:00',
      semester: 5,
      capacity: 40,
      status: 'scheduled',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(c4, {
      sectionName: 'BSSE-5B',
      subjectId: s3.id,
      subjectCode: 'SE-303',
      subjectTitle: 'Software Requirements Engineering',
      teacherId: t1.id,
      teacherName: 'Dr. Zaigham Mushtaq',
      room: 'Lecture Hall 105',
      dayOfWeek: 'Thursday',
      startTime: '09:30',
      endTime: '11:00',
      semester: 5,
      capacity: 45,
      status: 'scheduled',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch2.commit();

    const batch3 = writeBatch(db);
    for (const stu of sampleStudents.slice(0, 4)) {
      batch3.set(doc(db, 'classes', c1.id, 'enrollments', stu.ref.id), {
        studentId: stu.ref.id,
        rollNumber: stu.roll,
        studentName: stu.name,
        enrolledBy: uid,
        enrolledAt: serverTimestamp(),
      });
      batch3.set(doc(db, 'student_enrollments', `${c1.id}_${stu.ref.id}`), {
        classId: c1.id,
        studentId: stu.ref.id,
        studentUid: '',
        rollNumber: stu.roll,
        subjectCode: 'SE-301',
        subjectTitle: 'Project 1 (Lab)',
        sectionName: 'BSSE-5A',
        teacherName: 'Dr. Zaigham Mushtaq',
        room: 'SE Lab 01',
        dayOfWeek: 'Monday',
        startTime: '09:00',
        endTime: '11:00',
        semester: 5,
        ownerId: uid,
        updatedAt: serverTimestamp(),
      });

      batch3.set(doc(db, 'classes', c2.id, 'enrollments', stu.ref.id), {
        studentId: stu.ref.id,
        rollNumber: stu.roll,
        studentName: stu.name,
        enrolledBy: uid,
        enrolledAt: serverTimestamp(),
      });
      batch3.set(doc(db, 'student_enrollments', `${c2.id}_${stu.ref.id}`), {
        classId: c2.id,
        studentId: stu.ref.id,
        studentUid: '',
        rollNumber: stu.roll,
        subjectCode: 'SE-302',
        subjectTitle: 'Database Management Systems',
        sectionName: 'BSSE-5A',
        teacherName: 'Engr. Ayesha Tariq',
        room: 'Lecture Hall 203',
        dayOfWeek: 'Tuesday',
        startTime: '10:00',
        endTime: '11:30',
        semester: 5,
        ownerId: uid,
        updatedAt: serverTimestamp(),
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const attId = `${c1.id}_${today}`;
    batch3.set(doc(db, 'attendance', attId), {
      classId: c1.id,
      subjectCode: 'SE-301',
      subjectTitle: 'Project 1 (Lab)',
      sectionName: 'BSSE-5A',
      date: today,
      presentCount: 3,
      absentCount: 0,
      lateCount: 1,
      totalMarked: 4,
      status: 'open',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch3.commit();

    const batch4 = writeBatch(db);
    sampleStudents.slice(0, 4).forEach((stu, idx) => {
      const stStatus = idx === 3 ? 'late' : 'present';
      const stRemarks = idx === 3 ? 'Arrived 10 mins after lab briefing' : '';
      batch4.set(doc(db, 'attendance', attId, 'records', stu.ref.id), {
        studentId: stu.ref.id,
        rollNumber: stu.roll,
        studentName: stu.name,
        status: stStatus,
        remarks: stRemarks,
        markedBy: uid,
        markedAt: serverTimestamp(),
      });
      batch4.set(doc(db, 'student_attendance', `${attId}_${stu.ref.id}`), {
        sessionId: attId,
        classId: c1.id,
        studentId: stu.ref.id,
        studentUid: '',
        rollNumber: stu.roll,
        subjectCode: 'SE-301',
        subjectTitle: 'Project 1 (Lab)',
        sectionName: 'BSSE-5A',
        date: today,
        status: stStatus,
        remarks: stRemarks,
        ownerId: uid,
        markedAt: serverTimestamp(),
      });
    });
    await batch4.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sample-seed');
  }
}
