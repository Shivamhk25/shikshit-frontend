// UI review: screenshots of the key screens at desktop and phone width, plus an axe accessibility check of each.
// Runs against the dev server with the API mocked in the browser, so no backend is needed.
//
//   npm run dev -- --port 5179 &   then   npm run ui:review
//
// Writes PNGs and axe-report.json to ui-review/ (git-ignored). Exits 1 when axe finds a serious or critical issue.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const BASE = process.env.UI_BASE ?? 'http://localhost:5179';
const OUT = process.env.UI_OUT ?? 'ui-review';
mkdirSync(OUT, { recursive: true });

const nav = [
  { screenId: 'home', label: 'Home', order: 1 },
  { screenId: 'onboarding', label: 'Onboarding', order: 2 },
  { screenId: 'control_tower', label: 'Control tower', order: 3 },
  { screenId: 'go_live', label: 'Go-live', order: 4 },
  { screenId: 'academic_years', label: 'Academic years', order: 21 },
  { screenId: 'year_rollover', label: 'Year rollover', order: 22 },
  { screenId: 'classes', label: 'Classes', order: 23 },
  { screenId: 'enquiries', label: 'Enquiries', order: 35 },
  { screenId: 'enquiry_discussions', label: 'Enquiry discussions', order: 36 },
  { screenId: 'registrations', label: 'Registrations', order: 37 },
  { screenId: 'admission_insights', label: 'Admission insights', order: 39 },
  { screenId: 'admissions', label: 'Admissions', order: 38 },
  { screenId: 'students', label: 'Students', order: 40 },
  { screenId: 'guardians', label: 'Guardians', order: 42 },
  { screenId: 'student_identity', label: 'Student identity', order: 44 },
  { screenId: 'promotions', label: 'Promotions', order: 45 },
  { screenId: 'transfers', label: 'Transfers', order: 46 },
  { screenId: 'student_conduct', label: 'Student conduct', order: 44 },
  { screenId: 'student_pauses', label: 'Pauses', order: 47 },
  { screenId: 'alumni', label: 'Alumni', order: 48 },
  { screenId: 'student_electives', label: 'Student electives', order: 49 },
  { screenId: 'attendance_insights', label: 'Attendance insights', order: 49 },
  { screenId: 'capture_attendance', label: 'Capture attendance', order: 49 },
  { screenId: 'elective_changes', label: 'Elective change requests', order: 50 },
  { screenId: 'scope_assignments', label: 'Class assignments', order: 60 },
  { screenId: 'users', label: 'Users', order: 61 },
  { screenId: 'roles', label: 'Roles', order: 62 },
  { screenId: 'parent_links', label: 'Parent accounts', order: 63 },
  { screenId: 'appearance', label: 'Appearance', order: 64 },
  { screenId: 'fee_categories', label: 'Fee categories', order: 55 },
  { screenId: 'fee_types', label: 'Fee types', order: 56 },
  { screenId: 'concession_types', label: 'Concession types', order: 57 },
  { screenId: 'fee_schedules', label: 'Fee schedules', order: 58 },
  { screenId: 'fee_structures', label: 'Fee structures', order: 59 },
  { screenId: 'fee_collection', label: 'Fee collection', order: 54 },
  { screenId: 'student_concessions', label: 'Student concessions', order: 59 },
  { screenId: 'student_fee_elections', label: 'Student fee elections', order: 59 },
  { screenId: 'payments', label: 'Payments', order: 54 },
  { screenId: 'payment_refunds', label: 'Payment refunds', order: 54 },
  { screenId: 'student_fee_collection_registers', label: 'Fee collection register', order: 54 },
  { screenId: 'fee_insights', label: 'Fee insights', order: 53 },
  { screenId: 'transport_fees', label: 'Transport fees', order: 59 },
  { screenId: 'registration_payments', label: 'Registration payments', order: 54 },
  { screenId: 'payment_declarations', label: 'Payment declarations', order: 54 },
  { screenId: 'payment_gateway_status', label: 'Online payments', order: 54 },
  { screenId: 'late_fee_rules', label: 'Late fee rules', order: 59 },
  { screenId: 'student_absences', label: 'Student absences', order: 52 },
  { screenId: 'attendance_registers', label: 'Attendance registers', order: 51 },
  { screenId: 'attendance_statuses', label: 'Attendance statuses', order: 50 },
  { screenId: 'entity_configs', label: 'Entity configs', order: 22 },
  { screenId: 'duty_types', label: 'Duty types', order: 34 },
  { screenId: 'circulars', label: 'Circulars', order: 72 },
  { screenId: 'instant_messages', label: 'Instant messages', order: 73 },
  { screenId: 'albums', label: 'Albums', order: 74 },
  { screenId: 'gallery', label: 'Gallery', order: 75 },
  { screenId: 'duty_rosters', label: 'Duty rosters', order: 34 },
  { screenId: 'duty_assignments', label: 'Duty assignments', order: 34 },
  { screenId: 'transport_stops', label: 'Transport stops', order: 66 },
  { screenId: 'transport_routes', label: 'Transport routes', order: 67 },
  { screenId: 'transport_vehicles', label: 'Transport vehicles', order: 68 },
  { screenId: 'transport_route_stop_mappings', label: 'Route stops', order: 69 },
  { screenId: 'transport_route_vehicle_mappings', label: 'Route vehicles', order: 69 },
  { screenId: 'examination_types', label: 'Examination types', order: 53 },
  { screenId: 'grade_scales', label: 'Grade scales', order: 53 },
  { screenId: 'examinations', label: 'Examinations', order: 53 },
  { screenId: 'entrance_exams', label: 'Entrance exams', order: 53 },
  { screenId: 'entrance_exam_mapping', label: 'Entrance exam mapping', order: 53 },
  { screenId: 'entrance_exam_registrations', label: 'Entrance exam registrations', order: 53 },
  { screenId: 'assignments', label: 'Assignments', order: 53 },
  { screenId: 'assignment_submissions', label: 'Assignment submissions', order: 53 },
  { screenId: 'assignment_insights', label: 'Assignment insights', order: 53 },
  { screenId: 'daily_diary', label: 'Daily diary', order: 34 },
  { screenId: 'certificate_templates', label: 'Certificate templates', order: 66 },
  { screenId: 'print_templates', label: 'Print templates', order: 67 },
  { screenId: 'report_card_templates', label: 'Report card templates', order: 68 },
  { screenId: 'approvals', label: 'Approvals', order: 70 },
  { screenId: 'profile', label: 'Profile', order: 90 },
];
const permissions = ['adm.admission_insights.view', 'onb.workspace.view', 'onb.control_tower.view', 'onb.control_tower.edit', 'onb.golive.view', 'onb.golive.signoff', 'aca.academic_years.view', 'aca.classes.view', 'adm.enquiry.view', 'adm.enquiry.create', 'adm.enquiry.edit', 'adm.enquiry.delete', 'adm.enquiry_discussions.view', 'adm.enquiry_discussions.create', 'adm.enquiry_discussions.edit', 'adm.enquiry_discussions.delete', 'stu.students.view', 'stu.students.create', 'stu.students.edit', 'stu.students.delete', 'iam.users.view', 'iam.users.create', 'iam.users.edit', 'iam.scope_assignments.view', 'iam.scope_assignments.edit', 'iam.roles.view', 'iam.roles.create', 'iam.roles.edit', 'iam.roles.delete', 'iam.parent_links.view', 'iam.parent_links.create', 'iam.parent_links.edit', 'iam.parent_links.delete', 'iam.appearance.view', 'iam.appearance.manage', 'adm.student_registrations.view', 'adm.student_registrations.create', 'adm.student_registrations.edit', 'adm.student_registrations.delete', 'adm.admissions.view', 'adm.admissions.create', 'stu.student_promotions.view', 'stu.student_promotions.create', 'stu.student_promotions.edit', 'stu.student_promotions.delete', 'stu.student_identity.view', 'stu.student_transfers.view', 'stu.student_transfers.create', 'stu.student_transfers.edit', 'stu.student_transfers.delete', 'stu.student_pauses.view', 'stu.student_pauses.create', 'stu.student_pauses.edit', 'stu.alumni.view'];
permissions.push('stu.student_conduct.view', 'stu.student_conduct.create', 'stu.student_conduct.edit', 'stu.student_conduct.delete', 'stu.student_electives.view', 'stu.student_electives.edit', 'stu.student_electives.delete', 'stu.student_elective_approvals.view', 'stu.student_elective_approvals.create', 'stu.student_elective_approvals.edit');
permissions.push('fee.fee_structures.view', 'fee.fee_structures.edit', 'fee.fee_collection.view', 'fee.fee_collection.create', 'fee.student_concessions.view', 'fee.student_concessions.create', 'fee.student_concessions.edit', 'fee.student_concessions.delete', 'fee.student_fee_elections.view', 'fee.student_fee_elections.create', 'fee.student_fee_elections.edit', 'fee.student_fee_elections.delete', 'fee.payments.view', 'fee.payment_refunds.view', 'fee.payment_refunds.create', 'fee.student_fee_collection_register.view', 'fee.fee_insights.view', 'fee.transport_fees.view', 'fee.transport_fees.create', 'fee.transport_fees.edit', 'fee.transport_fees.delete', 'fee.registration_payments.view', 'fee.registration_payments.create', 'fee.registration_payments.edit', 'fee.payment_declarations.view', 'fee.payment_declarations.edit', 'fee.payment_gateway_status.view', 'fee.payment_gateway_status.edit');
permissions.push('fee.fee_schedules.view', 'fee.fee_schedules.create', 'fee.fee_schedules.edit', 'fee.fee_schedules.delete', 'fee.late_fee_rules.view', 'fee.late_fee_rules.create', 'fee.late_fee_rules.edit', 'fee.late_fee_rules.delete');
permissions.push('att.attendance_insights.view');
permissions.push('att.capture_attendance.view', 'att.capture_attendance.create', 'att.capture_attendance.edit');
permissions.push('stf.my_workspace.view', 'stf.my_profile.view', 'stf.my_profile.edit', 'stf.my_profile.create', 'stf.my_profile.delete');
permissions.push('ten.year_rollover.view', 'ten.year_rollover.create', 'ten.year_rollover.edit');
permissions.push('fee.fee_category.view', 'fee.fee_category.create', 'fee.fee_category.edit', 'fee.fee_category.delete');
permissions.push('fee.fee_types.view', 'fee.fee_types.create', 'fee.fee_types.edit', 'fee.fee_types.delete');
permissions.push('fee.concession_types.view', 'fee.concession_types.create', 'fee.concession_types.edit', 'fee.concession_types.delete');
permissions.push('att.student_absences.view', 'att.student_absences.create', 'att.student_absences.edit', 'att.student_absences.delete');
permissions.push('att.attendance_registers.view', 'att.attendance_registers.create', 'att.attendance_registers.edit', 'att.attendance_registers.delete');
permissions.push('att.attendance_statuses.view', 'att.attendance_statuses.create', 'att.attendance_statuses.edit', 'att.attendance_statuses.delete');
permissions.push('crt.certificate_templates.view', 'crt.certificate_templates.create', 'crt.certificate_templates.edit', 'crt.certificate_templates.delete', 'crt.print_templates.view', 'crt.print_templates.create', 'crt.print_templates.edit', 'crt.print_templates.delete');
permissions.push('crt.report_card_templates.view', 'crt.report_card_templates.create', 'crt.report_card_templates.edit', 'crt.report_card_templates.delete');
permissions.push('ten.entity_configs.view', 'ten.entity_configs.create', 'ten.entity_configs.edit', 'ten.entity_configs.delete');
permissions.push('com.circulars.view', 'com.circulars.create', 'com.circulars.edit', 'com.circulars.delete');
permissions.push('com.gallery.view', 'iam.institute_settings.view', 'iam.institute_settings.manage');
permissions.push('com.albums.view', 'com.albums.create', 'com.albums.edit', 'com.albums.delete');
permissions.push('com.instant_messages.view', 'com.instant_messages.create', 'com.instant_messages.edit', 'com.instant_messages.delete');
permissions.push('aca.duty_types.view', 'aca.duty_types.create', 'aca.duty_types.edit', 'aca.duty_types.delete');
permissions.push('aca.duty_rosters.view', 'aca.duty_rosters.create', 'aca.duty_rosters.edit', 'aca.duty_rosters.delete');
permissions.push('aca.duty_assignments.view', 'aca.duty_assignments.create', 'aca.duty_assignments.edit', 'aca.duty_assignments.delete');
permissions.push('trn.transport_stops.view', 'trn.transport_stops.create', 'trn.transport_stops.edit', 'trn.transport_stops.delete');
permissions.push('trn.transport_routes.view', 'trn.transport_routes.create', 'trn.transport_routes.edit', 'trn.transport_routes.delete');
permissions.push('trn.transport_vehicles.view', 'trn.transport_vehicles.create', 'trn.transport_vehicles.edit', 'trn.transport_vehicles.delete');
permissions.push('trn.transport_route_stop_mappings.view', 'trn.transport_route_stop_mappings.create', 'trn.transport_route_stop_mappings.edit', 'trn.transport_route_stop_mappings.delete');
permissions.push('trn.transport_route_vehicle_mappings.view', 'trn.transport_route_vehicle_mappings.create', 'trn.transport_route_vehicle_mappings.edit', 'trn.transport_route_vehicle_mappings.delete');
permissions.push(...['examination_types', 'grade_scales', 'examinations', 'entrance_exams', 'entrance_exam_mapping', 'entrance_exam_registrations'].flatMap((r) => ['view', 'create', 'edit', 'delete'].map((a) => `exm.${r}.${a}`)));
permissions.push('aca.daily_diary.view', 'aca.daily_diary.create', 'aca.daily_diary.edit', 'aca.daily_diary.delete');
const admission = (n, o) => ({ id: `r${n}`, applicationNumber: `REG-0000${n}`, appliedOn: '2026-11-12', fullName: 'Diya Singh', dateOfBirth: '2021-03-14', gender: 'female', fatherName: 'Rahul Singh', motherName: null, guardianName: null, guardianPhone: '9810012345', classId: 'c1', className: 'Nursery', sectionId: null, sectionName: null, yearId: 'y1', yearName: '2027-28', status: 'accepted', admitted: false, admittedAt: null, studentId: null, studentCode: null, enrolledSectionName: null, rollNumber: null, ...o });
const admissions = [admission(43, {}), admission(46, { fullName: 'Kabir Iyer', gender: null, className: 'Class 1', classId: 'c2' }), admission(47, { fullName: 'Aarav Sharma', sectionName: 'A' })];
const students = [
  { id: '1', registrationCode: 'R-0001', firstName: 'Asha', fullName: 'Asha Rao', gender: 'female', dateOfBirth: '2015-06-01', status: 'active', currentClassName: 'Class 5', currentSectionName: 'A', currentRollNumber: '1' },
  { id: '2', registrationCode: 'R-0002', firstName: 'Kabir', fullName: 'Kabir Mehta', gender: 'male', dateOfBirth: '2015-02-11', status: 'active', currentClassName: 'Class 5', currentSectionName: 'A', currentRollNumber: '2' },
  { id: '3', registrationCode: 'R-0003', firstName: 'Meera', fullName: 'Meera Iyer', gender: 'female', dateOfBirth: '2014-11-23', status: 'paused', currentClassName: 'Class 5', currentSectionName: 'B', currentRollNumber: null },
];

// Control tower (ONB-01)
const towerDomain = (id, title, o) => ({ id, title, module: 'x', status: 'not_started', percent: 0, hasSource: false, note: 'No data source yet', checks: [], blockers: [], ownerId: null, ownerName: null, dueDate: null, overdue: false, state: 'open', openImports: 0, reviewRequestedAt: null, readyAt: null, ...o });
const towerDomains = [
  towerDomain('academic', 'Academic structure', { status: 'ready', percent: 100, hasSource: true, note: undefined, state: 'ready', ownerId: 'u1', ownerName: 'Asha Verma', readyAt: '2026-11-20T09:00:00Z', checks: [{ key: 'years', label: 'Academic years', done: 1, total: 1 }, { key: 'classes', label: 'Classes with sections', done: 12, total: 12 }] }),
  towerDomain('students', 'Students and guardians', { status: 'in_progress', percent: 62, hasSource: true, note: undefined, ownerId: 'u2', ownerName: 'Ravi Nair', dueDate: '2026-11-01', overdue: true, openImports: 2, checks: [{ key: 'students', label: 'Students with a class', done: 310, total: 500 }, { key: 'guardians', label: 'Students with a guardian', done: 280, total: 500 }] }),
  ...[['staff', 'Staff and HR'], ['fees', 'Fees'], ['library', 'Library'], ['transport', 'Transport'], ['residential', 'Residential'], ['cafeteria', 'Cafeteria'], ['inventory', 'Inventory'], ['health', 'Health'], ['devices', 'Devices and cards'], ['communication', 'Communication'], ['certificates', 'Certificates']].map(([id, title]) => towerDomain(id, title, { blockers: id === 'fees' ? [{ id: 'students', title: 'Students and guardians' }] : [] })),
];
let towerMode = 'ready';
// Promotions (STU-07)
let promoMode = 'draft';
const promoBatch = (o) => ({ id: 'b1', fromYearId: 'y1', fromYearName: '2026-27', toYearId: 'y2', toYearName: '2027-28', fromClassId: 'c5', fromClassName: 'Class 5', fromSectionId: 'sa', fromSectionName: 'Section A', rollMode: 'alphabetical', note: null, status: 'draft', studentCount: 5, promoteCount: 3, repeatCount: 1, graduateCount: 0, leaveOutCount: 1, committedAt: null, committedByName: null, undoUntil: null, canUndo: false, duesOverrideReason: null, undoneAt: null, undoneByName: null, undoReason: null, createdAt: '2026-11-20T04:00:00Z', updatedAt: '2026-11-20T04:00:00Z', ...o });
const promoPeople = [['s1', 'R-0001', 'Asha Rao', 'active', '1'], ['s2', 'R-0002', 'Kabir Mehta', 'active', '2'], ['s3', 'R-0003', 'Meera Iyer', 'paused', '3'], ['s4', 'R-0004', 'Zoya Khan', 'active', '4'], ['s5', 'R-0005', 'Dev Patel', 'active', '5']];
const promoCandidates = promoPeople.map(([studentId, registrationCode, studentName, studentStatus, rollNumber]) => ({ studentId, registrationCode, studentName, studentStatus, enrollmentId: `e${studentId}`, rollNumber, decision: studentStatus === 'active' ? 'promote' : 'leave_out', toClassId: studentStatus === 'active' ? 'c6' : null, toClassName: studentStatus === 'active' ? 'Class 6' : null }));
const promoRows = (committed) => promoPeople.map(([studentId, registrationCode, studentName, studentStatus, rollNumber], i) => ({ studentId, registrationCode, studentName, studentStatus, enrollmentId: `e${studentId}`, rollNumber, decision: studentStatus !== 'active' ? 'leave_out' : studentId === 's5' ? 'repeat' : 'promote', toClassId: studentStatus !== 'active' ? null : studentId === 's5' ? 'c5' : 'c6', toClassName: null, toSectionId: null, toSectionName: null, newRollNumber: null, newEnrollmentId: committed && studentStatus === 'active' ? `n${i}` : null, enrolledClassName: committed && studentStatus === 'active' ? (studentId === 's5' ? 'Class 5' : 'Class 6') : null, enrolledSectionName: committed && studentStatus === 'active' ? 'Section A' : null, enrolledRollNumber: committed && studentStatus === 'active' ? String(i + 1) : null }));
const promoOutcome = (problem) => ({ batch: promoBatch({}), committed: false, alreadyCommitted: false, undone: false, alreadyUndone: false, enrolledCount: problem ? 3 : 4, graduatedCount: 0, leftOutCount: 1, problemCount: problem ? 1 : 0, duesOverridden: false,
  warnings: ['Class 6 (Section A) would have 31 students; its capacity is 30.'],
  rows: promoRows(false).map((r, i) => ({ studentId: r.studentId, registrationCode: r.registrationCode, studentName: r.studentName, decision: r.decision, outcome: r.decision === 'leave_out' ? 'leave_out' : problem && r.studentId === 's2' ? 'problem' : 'enrol', toClassId: r.toClassId, toClassName: r.decision === 'repeat' ? 'Class 5' : 'Class 6', toSectionId: 'sa', toSectionName: 'Section A', rollNumber: problem && r.studentId === 's2' ? null : String(i + 1), enrollmentId: null,
    problems: problem && r.studentId === 's2' ? [{ field: 'rollNumber', code: 'roll_taken', message: 'Roll number 2 is already used in Class 6 (Section A).' }] : [] })) });
const enquiry = (id, o) => ({ id, code: `ENQ-${id}`, enquirerName: 'Sunil Kumar', phone: '9810012345', email: null, childName: 'Anaya Kumar', dateOfBirth: '2021-03-14', classId: 'c1', classCode: 'NUR', className: 'Nursery', yearId: 'y1', yearName: '2027-28', source: 'walk_in', status: 'new', followUpDate: null, followUpDue: false, notes: null, assignedToId: null, assignedToName: null, createdAt: '2026-11-18T00:00:00Z', updatedAt: '2026-11-18T00:00:00Z', ...o });
const enquiries = [
  enquiry('101', { followUpDate: '2026-11-20', followUpDue: true, assignedToId: 'u2', assignedToName: 'Ravi Nair', status: 'contacted' }),
  enquiry('102', { enquirerName: 'Neha Verma', childName: 'Ishaan Verma', className: 'Class 1', source: 'website', status: 'visit_scheduled', followUpDate: '2026-12-02', assignedToId: 'u1', assignedToName: 'Asha Verma' }),
  enquiry('103', { enquirerName: 'Rahul Singh', childName: 'Diya Singh', className: 'UKG', source: 'referral', status: 'converted' }),
  enquiry('104', { enquirerName: 'Meena Iyer', childName: 'Kabir Iyer', className: null, source: 'social', status: 'closed' }),
  enquiry('105', { enquirerName: 'Priya Sharma', childName: 'Aarav Sharma', className: 'Class 3', source: 'phone', phone: '9822234567' }),
];
const discussion = (id, o) => ({ id, enquiryId: '101', enquiryCode: 'ENQ-000101', enquiryChildName: 'Anaya Kumar', contactedAt: '2026-11-20T09:00:00Z', channel: 'call', summary: 'Asked about the fee for Nursery', notes: null, outcome: 'interested', nextFollowUpDate: null, language: 'hi', loggedById: 'u1', loggedByName: 'Asha Verma', createdAt: '2026-11-20T09:05:00Z', updatedAt: '2026-11-20T09:05:00Z', ...o });
const discussions = [
  discussion('d1', { contactedAt: '2026-11-22T11:15:00Z', channel: 'visit', summary: 'Visited the campus with both parents', notes: 'Liked the activity room. Wants to know about the school bus route from Sector 14.', outcome: 'visit_scheduled', language: 'en', nextFollowUpDate: '2026-11-29' }),
  discussion('d2', { contactedAt: '2026-11-20T09:00:00Z' }),
  discussion('d3', { enquiryId: '102', enquiryCode: 'ENQ-000102', enquiryChildName: 'Ishaan Verma', contactedAt: '2026-11-19T14:40:00Z', channel: 'whatsapp', summary: 'Sent the fee structure and prospectus', outcome: 'call_back_later', language: 'mr', loggedByName: 'Ravi Nair', nextFollowUpDate: '2026-12-02' }),
  discussion('d4', { enquiryId: '104', enquiryCode: 'ENQ-000104', enquiryChildName: 'Kabir Iyer', contactedAt: '2026-11-18T05:30:00Z', channel: 'call', summary: 'Phone was switched off', outcome: 'not_reachable', language: 'ta', loggedByName: 'Ravi Nair' }),
];
const registration = (n, o) => ({ id: `r${n}`, applicationNumber: `REG-0000${n}`, appliedOn: '2026-11-16', firstName: 'Anaya', middleName: null, lastName: 'Kumar', fullName: 'Anaya Kumar', dateOfBirth: '2021-03-14', gender: 'female', fatherName: 'Sunil Kumar', motherName: null, guardianName: null, guardianPhone: '9810012345', siblingStudentCode: null, classId: 'c1', classCode: 'NUR', className: 'Nursery', sectionId: null, sectionName: null, yearId: 'y1', yearName: '2027-28', status: 'submitted', enquiryId: null, enquiryCode: null, createdAt: '2026-11-16T00:00:00Z', updatedAt: '2026-11-16T00:00:00Z', ...o });
const registrations = [
  registration(41, {}),
  registration(42, { firstName: 'Ishaan', lastName: 'Verma', fullName: 'Ishaan Verma', gender: 'male', className: 'Class 1', sectionName: 'A', status: 'under_review', appliedOn: '2026-11-14', enquiryCode: 'ENQ-102' }),
  registration(43, { firstName: 'Diya', lastName: 'Singh', fullName: 'Diya Singh', className: 'UKG', status: 'accepted', appliedOn: '2026-11-12' }),
  registration(44, { firstName: 'Kabir', lastName: 'Iyer', fullName: 'Kabir Iyer', gender: null, className: 'Class 3', status: 'rejected', appliedOn: '2026-11-09' }),
  registration(45, { firstName: 'Aarav', lastName: 'Sharma', fullName: 'Aarav Sharma', gender: 'male', status: 'withdrawn', appliedOn: '2026-11-03' }),
];
const insights = {
  asOf: '2026-11-23T10:00:00Z', trendFrom: '2025-12', trendTo: '2026-11',
  enquiries: { total: 1250, byStatus: { new: 400, contacted: 300, visit_scheduled: 150, converted: 300, closed: 100 }, bySource: { walk_in: 500, phone: 250, website: 200, referral: 150, social: 100, other: 50 } },
  followUps: { due: 12, dueToday: 5, overdue: 7 },
  registrations: { total: 480, admitted: 180, byStatus: { submitted: 100, under_review: 80, accepted: 240, rejected: 40, withdrawn: 20 } },
  conversion: { enquiryToRegistration: { of: 1250, converted: 400, rate: 0.32 }, registrationToAccepted: { of: 480, converted: 240, rate: 0.5 }, acceptedToAdmitted: { of: 240, converted: 180, rate: 0.75 } },
  trend: [['2025-12', 40, 10], ['2026-01', 90, 30], ['2026-02', 140, 55], ['2026-03', 210, 80], ['2026-04', 180, 70], ['2026-05', 60, 25], ['2026-06', 30, 8], ['2026-07', 55, 12], ['2026-08', 120, 40], ['2026-09', 150, 60], ['2026-10', 130, 55], ['2026-11', 45, 35]].map(([month, enquiries, registrations]) => ({ month, enquiries, registrations })),
};
const emptyInsights = { ...insights, enquiries: { total: 0, byStatus: { new: 0, contacted: 0, visit_scheduled: 0, converted: 0, closed: 0 }, bySource: { walk_in: 0, phone: 0, website: 0, referral: 0, social: 0, other: 0 } }, followUps: { due: 0, dueToday: 0, overdue: 0 }, registrations: { total: 0, admitted: 0, byStatus: { submitted: 0, under_review: 0, accepted: 0, rejected: 0, withdrawn: 0 } }, conversion: { enquiryToRegistration: { of: 0, converted: 0, rate: null }, registrationToAccepted: { of: 0, converted: 0, rate: null }, acceptedToAdmitted: { of: 0, converted: 0, rate: null } }, trend: insights.trend.map((t) => ({ ...t, enquiries: 0, registrations: 0 })) };
let insightsMode = 'ready';
const users = [
  { id: 'u1', username: 'asha.verma', displayName: 'Asha Verma', email: 'asha@springfield.edu.in', phone: null, personType: 'staff', staffType: 'non_teaching', status: 'active', lockedUntil: null, lastLoginAt: '2026-11-20T09:12:00Z' },
  { id: 'u2', username: 'r.nair', displayName: 'Ravi Nair', email: 'ravi@springfield.edu.in', phone: null, personType: 'staff', staffType: 'teaching', status: 'invited', lockedUntil: null, lastLoginAt: null },
  { id: 'u3', username: 'p.sharma', displayName: 'Priya Sharma', email: null, phone: '9876543210', personType: 'staff', staffType: null, status: 'locked', lockedUntil: null, lastLoginAt: '2026-10-02T07:40:00Z' },
  { id: 'u4', username: 'k.das', displayName: 'Kunal Das', email: null, phone: null, personType: 'guardian', staffType: null, status: 'disabled', lockedUntil: null, lastLoginAt: '2026-06-14T11:05:00Z' },
];
const catalog = [
  ...['view', 'create', 'edit', 'delete', 'export'].map((a) => ({ code: `iam.users.${a}`, module: 'iam', resource: 'users', action: a, sensitive: false })),
  ...['view', 'create', 'edit', 'delete'].map((a) => ({ code: `iam.roles.${a}`, module: 'iam', resource: 'roles', action: a, sensitive: false })),
  ...['view', 'edit'].map((a) => ({ code: `iam.scope_assignments.${a}`, module: 'iam', resource: 'scope_assignments', action: a, sensitive: false })),
  ...['view', 'create', 'edit', 'delete', 'export'].map((a) => ({ code: `stu.students.${a}`, module: 'stu', resource: 'students', action: a, sensitive: true })),
  ...['view', 'create', 'edit', 'delete'].map((a) => ({ code: `stu.student_addresses.${a}`, module: 'stu', resource: 'student_addresses', action: a, sensitive: true })),
  ...['view', 'create', 'edit', 'delete'].map((a) => ({ code: `stu.student_documents.${a}`, module: 'stu', resource: 'student_documents', action: a, sensitive: true })),
];
const roles = [
  { id: 'r1', code: 'admin', name: 'Admin', description: 'Full visibility and management inside the institute.', isSystem: true, holderCount: 2, permissionCount: 27, updatedAt: '2026-11-01T00:00:00Z' },
  { id: 'r2', code: 'teacher', name: 'Teacher', description: 'Their own class sections.', isSystem: true, holderCount: 38, permissionCount: 6, updatedAt: '2026-11-01T00:00:00Z' },
  { id: 'r3', code: 'front_office', name: 'Front office', description: 'Admissions desk and student records.', isSystem: false, holderCount: 3, permissionCount: 9, updatedAt: '2026-11-18T00:00:00Z' },
];
const frontOffice = { ...roles[2], grants: [{ permission: 'stu.students.view', scope: 'tenant' }, { permission: 'stu.students.create', scope: 'tenant' }, { permission: 'stu.students.edit', scope: 'tenant' }, { permission: 'stu.student_addresses.view', scope: 'tenant' }, { permission: 'iam.users.view', scope: 'tenant' }] };

const platformPlans = [
  { code: 'standard', name: 'Standard', modules: ['iam', 'wfl', 'onb', 'aca', 'adm', 'stu', 'fee', 'att', 'exm', 'asg', 'crt', 'slf', 'stf', 'com', 'dsh', 'rpt'] },
  { code: 'premium', name: 'Premium', modules: ['iam', 'wfl', 'onb', 'aca', 'adm', 'stu', 'fee', 'att', 'exm', 'asg', 'crt', 'slf', 'stf', 'com', 'dsh', 'rpt', 'lrn', 'lib', 'trn', 'hrp', 'inv'] },
  { code: 'enterprise', name: 'Enterprise', modules: ['iam', 'wfl', 'onb', 'aca', 'adm', 'stu', 'fee', 'att', 'exm', 'asg', 'crt', 'slf', 'stf', 'com', 'dsh', 'rpt', 'lrn', 'lib', 'trn', 'hrp', 'inv', 'aia'] },
];
const platformInstitutes = [
  { id: 'i1', code: 'springfield', name: 'Springfield Public School', status: 'live', planCode: 'premium', planName: 'Premium', modules: ['iam', 'onb', 'aca', 'adm', 'stu', 'fee', 'att', 'exm', 'lib', 'trn'], createdAt: '2026-06-02T00:00:00Z', wentLiveAt: '2026-07-01T00:00:00Z' },
  { id: 'i2', code: 'gurukul-pune', name: 'Gurukul Vidyalaya, Pune', status: 'onboarding', planCode: 'standard', planName: 'Standard', modules: ['iam', 'onb', 'aca', 'stu'], createdAt: '2026-11-18T00:00:00Z', wentLiveAt: null },
  { id: 'i3', code: 'st-marys-convent', name: "St. Mary's Convent School", status: 'suspended', planCode: 'standard', planName: 'Standard', modules: ['iam', 'aca', 'stu', 'fee'], createdAt: '2026-03-11T00:00:00Z', wentLiveAt: '2026-04-01T00:00:00Z' },
];
const parentAccounts = [
  { userId: 'p1', username: 'sunil.kumar', displayName: 'Sunil Kumar', status: 'active', guardianId: 'g1', guardianName: 'Sunil Kumar', guardianPhone: '9810012345', children: [
    { linkId: 'l1', studentId: 's1', studentName: 'Kabir Kumar', registrationCode: 'SPS-2041', relation: 'father', noAccess: false },
    { linkId: 'l2', studentId: 's2', studentName: 'Anaya Kumar', registrationCode: 'SPS-2213', relation: 'father', noAccess: false },
  ] },
  { userId: 'p2', username: 'neha.verma', displayName: 'Neha Verma', status: 'invited', guardianId: 'g2', guardianName: 'Neha Verma', guardianPhone: '9822234567', children: [
    { linkId: 'l3', studentId: 's3', studentName: 'Ishaan Verma', registrationCode: 'SPS-1987', relation: 'mother', noAccess: false },
  ] },
  { userId: 'p3', username: 'rahul.s', displayName: 'Rahul Singh', status: 'active', guardianId: 'g3', guardianName: 'Rahul Singh', guardianPhone: '9833345678', children: [
    { linkId: 'l4', studentId: 's4', studentName: 'Diya Singh', registrationCode: 'SPS-2102', relation: 'father', noAccess: true },
  ] },
];

const ago = (mins) => new Date(Date.now() - mins * 60_000).toISOString();
const notifications = [
  { id: 'n1', kind: 'user.password_reset', title: 'Your password was reset', body: 'An administrator reset your password. Sign in again with the new one-time link.', link: '/profile', createdAt: ago(4), readAt: null },
  { id: 'n2', kind: 'user.invited', title: 'Ravi Nair accepted the invitation', body: 'Ravi Nair set a password and can now sign in to Springfield Public School.', link: '/users', createdAt: ago(95), readAt: null },
  { id: 'n3', kind: 'import.finished', title: 'Student import finished', body: '118 students were added and 2 rows need a look. Download the list of rows that were skipped.', link: null, createdAt: ago(60 * 26), readAt: null },
  { id: 'n4', kind: 'user.locked', title: 'An account was locked', body: 'Priya Sharma was locked after five wrong passwords.', link: '/users', createdAt: ago(60 * 24 * 4), readAt: ago(60 * 24 * 3) },
];

const transfer = (n, status, o) => ({ id: `t${n}`, student: { id: `s${n}`, name: 'Asha Rao', registrationCode: `R-000${n}` }, className: 'Class 5', sectionName: 'A', yearName: '2026-27', requestedOn: '2026-11-10', reason: 'relocation', reasonNote: null, destinationSchool: 'Pune Public School', lastAttendanceDate: '2026-11-08', status, approvalRequestId: status === 'requested' ? 'ap1' : null, tcNumber: null, tcIssuedOn: null, dues: { status: 'not_tracked', note: 'Fee dues are not tracked yet.' }, createdAt: '2026-11-10T04:00:00Z', updatedAt: '2026-11-10T04:00:00Z', ...o });
const transfers = [
  transfer(1, 'requested', { student: { id: 's1', name: 'Kabir Mehta', registrationCode: 'R-0002' }, reason: 'other', reasonNote: 'Moving abroad for a year; the family expects to return in 2028.' }),
  transfer(2, 'approved', { student: { id: 's2', name: 'Meera Iyer', registrationCode: 'R-0003' }, className: 'Class 8', sectionName: 'B', reason: 'another_school', requestedOn: '2026-11-05' }),
  transfer(3, 'completed', { tcNumber: 'TC-000012', tcIssuedOn: '2026-11-20', requestedOn: '2026-11-01', reason: 'health' }),
  transfer(4, 'rejected', { student: { id: 's4', name: 'Ishaan Verma', registrationCode: 'R-0007' }, className: 'Class 3', sectionName: null, reason: 'financial', requestedOn: '2026-10-28' }),
  transfer(5, 'cancelled', { student: { id: 's5', name: 'Diya Singh', registrationCode: 'R-0009' }, className: null, sectionName: null, yearName: null, reason: 'relocation', destinationSchool: null, lastAttendanceDate: null, requestedOn: '2026-10-20' }),
];
const certificate = { tcNumber: 'TC-000012', issuedOn: '2026-11-20', schoolName: 'Springfield Public School', student: { fullName: 'Asha Rao', registrationCode: 'R-0003', dateOfBirth: '2015-06-01', gender: 'female', admissionDate: '2021-04-05' }, className: 'Class 5', sectionName: 'A', yearName: '2026-27', lastAttendanceDate: '2026-11-08', reason: 'health', reasonLabel: 'Health', reasonNote: 'Advised a change of climate by the family doctor.', destinationSchool: 'Pune Public School', guardians: [{ name: 'Meera Rao', relation: 'mother' }, { name: 'Anil Rao', relation: 'father' }] };
let transfersMode = 'ready';
let identityMode = 'ready';
const identityMatches = [
  { id: 's1', registrationCode: 'R-0001', fullName: 'Asha Rao', status: 'active', className: 'Class 5', sectionName: 'A', hasPhoto: true },
  { id: 's2', registrationCode: 'R-0014', fullName: 'Ashwin Kumar', status: 'paused', className: 'Class 7', sectionName: 'B', hasPhoto: false },
];
const identityCard = (hidden) => ({
  id: 's1', registrationCode: 'R-0001', fullName: 'Asha Rao', status: 'active', gender: 'female', dateOfBirth: '2015-06-01', hasPhoto: true, contactsVisible: !hidden,
  enrollment: { academicYear: '2026-27', className: 'Class 5', sectionName: 'A', rollNumber: '12' },
  guardians: [
    { id: 'g1', name: 'Meera Rao', relation: 'mother', isPrimary: true, isLegalCustody: true, canPickup: true, phone: hidden ? null : '9811122233', email: hidden ? null : 'meera.rao@example.test' },
    { id: 'g2', name: 'Anil Rao', relation: 'father', isPrimary: false, isLegalCustody: true, canPickup: false, phone: hidden ? null : '9811144455', email: null },
  ],
  idCard: { instituteName: 'Springfield Public School', studentName: 'Asha Rao', registrationCode: 'R-0001', classSection: 'Class 5 - A', rollNumber: '12', dateOfBirth: '2015-06-01', academicYear: '2026-27', validUntil: '2027-03-31', primaryGuardianName: 'Meera Rao', emergencyPhone: hidden ? null : '9811122233' },
});
async function identityFind(p) {
  await p.getByLabel('Name or registration code').fill('Ash');
  await p.getByRole('button', { name: /Asha Rao/ }).click();
  await p.waitForSelector('[data-testid=identity-card]');
}
// Student electives (STU-04) and change requests (STU-05)
const elSubj = (id, name) => ({ id, code: id.toUpperCase(), name });
const elGroup = { id: 'g1', name: 'Stream subjects', code: null, minSubjects: 1, maxSubjects: 2, enforceLimits: true };
const elChoice = (n, name, subjects, o) => ({ id: `e${n}`, student: { id: `s${n}`, name, registrationCode: `R-000${n}` }, yearId: 'y1', yearName: '2026-27', classId: 'c5', className: 'Class 11', sectionId: 'sa', sectionName: 'A', group: elGroup, subjects, offered: [elSubj('m', 'Mathematics'), elSubj('b', 'Biology'), elSubj('cs', 'Computer Science')], status: 'chosen', withinLimits: true, warnings: [], createdAt: '2026-11-01T04:00:00Z', updatedAt: '2026-11-01T04:00:00Z', ...o });
const elChoices = [
  elChoice(1, 'Asha Rao', [elSubj('m', 'Mathematics'), elSubj('b', 'Biology')], { status: 'confirmed' }),
  elChoice(2, 'Kabir Mehta', [elSubj('cs', 'Computer Science')]),
  elChoice(3, 'Meera Iyer', [], { withinLimits: false, warnings: [{ code: 'below_minimum', message: 'Below the minimum of 1 subject.' }] }),
];
const elChange = (n, status, o) => ({ id: `ch${n}`, student: { id: `s${n}`, name: 'Asha Rao', registrationCode: `R-000${n}` }, yearId: 'y1', yearName: '2026-27', className: 'Class 11', sectionName: 'A', group: { id: 'g1', name: 'Stream subjects' }, choiceId: 'e1', fromSubject: elSubj('m', 'Mathematics'), toSubject: elSubj('b', 'Biology'), wantedFrom: '2026-12-01', reason: 'Wants to study medicine after school.', status, approvalRequestId: status === 'requested' ? 'ap1' : null, requestedBy: { id: 'u1', name: 'Asha Verma' }, decision: null, cancelledAt: null, createdAt: '2026-11-20T04:00:00Z', updatedAt: '2026-11-20T04:00:00Z', ...o });
const elChanges = [elChange(1, 'requested', { student: { id: 's2', name: 'Kabir Mehta', registrationCode: 'R-0002' } }), elChange(2, 'approved', { decision: { outcome: 'approved', decidedBy: { id: 'u2', name: 'Ravi Nair' }, decidedAt: '2026-11-21T04:00:00Z', note: 'Fine.' } }), elChange(3, 'rejected', { decision: { outcome: 'rejected', decidedBy: { id: 'u2', name: 'Ravi Nair' }, decidedAt: '2026-11-21T04:00:00Z', note: 'Too late in the term.' } })];
const elRoster = { year: { id: 'y1', name: '2026-27' }, class: { id: 'c5', name: 'Class 11' }, section: { id: 'sa', name: 'A' }, group: elGroup, offered: [elSubj('m', 'Mathematics'), elSubj('b', 'Biology'), elSubj('cs', 'Computer Science')], students: elChoices.map((c, i) => ({ student: c.student, rollNumber: String(i + 1), choiceId: c.id, status: c.status, subjects: c.subjects, withinLimits: c.withinLimits, warnings: c.warnings })) };
let electivesMode = 'ready';
const elRosterOpen = async (p) => { await p.getByRole('tab', { name: 'Class roster' }).click(); await p.getByLabel('Academic year').selectOption('y1'); await p.getByLabel('Class', { exact: true }).selectOption('c5'); await p.getByRole('combobox', { name: 'Section' }).selectOption({ index: 1 }); await p.getByLabel('Elective group').selectOption('g1'); await p.getByRole('button', { name: 'Show students' }).click(); await p.waitForSelector('role=checkbox[name="Biology for Kabir Mehta"]'); };
// Attendance insights (ATT-06)
const attCounts = (present, absent, late) => ({ present, absent, late, excused: 0, halfDay: 0, holiday: 0, total: present + absent + late });
const attInsights = { from: '2026-11-01', to: '2026-11-07', threshold: 75, registers: 12, counts: attCounts(180, 22, 8), rate: 89.5,
  trend: ['01', '02', '03', '04', '05', '06', '07'].map((d, i) => ({ date: `2026-11-${d}`, counts: attCounts(26 - (i % 3), 3 + (i % 3), 1), rate: [93.3, 86.7, 83.3, 93.3, 86.7, 83.3, 90][i] })),
  absentees: [{ studentId: 's1', name: 'Kabir Mehta', registrationCode: 'R-0002', className: 'Class 5', sectionName: 'A', statusName: 'Absent' }, { studentId: 's2', name: 'Meera Iyer', registrationCode: 'R-0003', className: 'Class 6', sectionName: 'B', statusName: 'Absent' }],
  defaulters: [{ studentId: 's1', name: 'Kabir Mehta', registrationCode: 'R-0002', className: 'Class 5', sectionName: 'A', rate: 57.1, days: 7 }] };
// Capture attendance (ATT-01)
const capStatuses = [{ id: 'p', code: 'P', name: 'Present', category: 'present', color: '#2E7D32', isDefault: true }, { id: 'a', code: 'A', name: 'Absent', category: 'absent', color: '#C62828', isDefault: false }, { id: 'l', code: 'L', name: 'Late', category: 'late', color: '#ED6C02', isDefault: false }];
const capSheet = { year: { id: 'y1', name: '2026-27' }, class: { id: 'c5', name: 'Class 5' }, section: { id: 'sa', name: 'Section A' }, date: '2026-07-01', register: null, statuses: capStatuses, locked: false, locksAt: '2026-07-01T18:29:00Z', editable: true,
  students: [['s1', 'Asha Rao', 'R-0001', '1'], ['s2', 'Kabir Mehta', 'R-0002', '2'], ['s3', 'Meera Iyer', 'R-0003', '3']].map(([studentId, name, registrationCode, rollNumber]) => ({ studentId, name, registrationCode, rollNumber, statusId: 'p', marked: false, earlyCheckout: false, note: null, onApprovedLeave: studentId === 's3' })) };
const capOpen = async (p) => { await p.getByLabel('Academic year').selectOption({ index: 1 }); await p.getByLabel('Class', { exact: true }).selectOption({ index: 1 }); await p.getByRole('combobox', { name: 'Section' }).selectOption({ index: 1 }); await p.getByRole('button', { name: 'Show students' }).click(); await p.waitForSelector('text=Kabir Mehta'); };
// Student pauses (STU-09) and Alumni (STU-10)
const pause = (n, status, o) => ({ id: `p${n}`, student: { id: `s${n}`, name: 'Asha Rao', registrationCode: `R-000${n}` }, className: 'Class 5', sectionName: 'A', yearName: '2026-27', pausedFrom: '2026-11-03', days: status === 'cancelled' ? null : 20, expectedBack: '2026-12-15', overdue: false, reason: 'illness', reasonNote: null, status, endedOn: status === 'ended' ? '2026-11-23' : null, closeNote: null, figures: { owed: { status: 'not_tracked', note: 'Fee dues are not tracked yet' }, missed: { status: 'not_tracked', note: 'Attendance is not tracked yet' } }, createdAt: '2026-11-03T04:00:00Z', updatedAt: '2026-11-03T04:00:00Z', ...o });
const pauses = [
  pause(1, 'active', { student: { id: 's1', name: 'Kabir Mehta', registrationCode: 'R-0002' }, reason: 'family_relocation', reasonNote: 'Parents are posted in Dubai for the term.' }),
  pause(2, 'active', { student: { id: 's2', name: 'Meera Iyer', registrationCode: 'R-0003' }, className: 'Class 8', sectionName: 'B', overdue: true, expectedBack: '2026-11-15', days: 25, reason: 'other', reasonNote: 'Training camp for the state team.' }),
  pause(3, 'ended', { days: 14, pausedFrom: '2026-10-01', expectedBack: '2026-10-20', closeNote: 'Recovered fully.' }),
  pause(4, 'cancelled', { student: { id: 's4', name: 'Ishaan Verma', registrationCode: 'R-0007' }, className: null, sectionName: null, yearName: null, expectedBack: null, reason: 'financial', pausedFrom: '2026-09-12' }),
];
const alumniRow = (n, o) => ({ id: `a${n}`, name: 'Farid Khan', registrationCode: `R-010${n}`, admissionDate: '2018-04-02', lastClassName: 'Class 8', lastSectionName: 'A', yearName: '2025-26', reason: 'graduated', reasonLabel: 'Graduated', exitDate: '2026-03-31', tcNumber: null, destinationSchool: null, lastAttendanceDate: null, ...o });
const alumni = [
  alumniRow(1, {}),
  alumniRow(2, { name: 'Tara Nair', lastClassName: 'Class 5', lastSectionName: 'B', reason: 'transferred', reasonLabel: 'Transferred', exitDate: '2026-03-12', tcNumber: 'TC-000012', destinationSchool: 'Pune Public School', lastAttendanceDate: '2026-03-10' }),
  alumniRow(3, { name: 'Gita Menon', lastClassName: 'Class 8', lastSectionName: 'B' }),
  alumniRow(4, { name: 'Manu Joshi', lastClassName: 'Class 7', lastSectionName: null, yearName: '2024-25', reason: 'other', reasonLabel: 'Other', exitDate: null }),
];
const conduct = [
  { id: 'k1', studentId: 's1', registrationCode: 'R-0002', studentName: 'Kabir Mehta', kind: 'misconduct', category: 'Late to class', severity: 'minor', happenedOn: '2026-11-10', description: 'Came in ten minutes after the bell, twice in one week.', actionTaken: 'Spoke to the student.', familyInformed: false, createdAt: '2026-11-10T04:00:00Z', updatedAt: '2026-11-10T04:00:00Z' },
  { id: 'k2', studentId: 's2', registrationCode: 'R-0003', studentName: 'Meera Iyer', kind: 'merit', category: 'Sports', severity: 'major', happenedOn: '2026-11-05', description: 'Won gold at the inter-school relay.', actionTaken: null, familyInformed: true, createdAt: '2026-11-05T04:00:00Z', updatedAt: '2026-11-05T04:00:00Z' },
  { id: 'k3', studentId: 's3', registrationCode: 'R-0004', studentName: 'Asha Rao', kind: 'misconduct', category: null, severity: 'moderate', happenedOn: '2026-10-28', description: null, actionTaken: 'Parents called in.', familyInformed: true, createdAt: '2026-10-28T04:00:00Z', updatedAt: '2026-10-28T04:00:00Z' },
];
let conductMode = 'ready';
let pausesMode = 'ready';
let alumniMode = 'ready';
let dutyMode = 'ready';
// Communication (COM-06, COM-04, COM-02, COM-01). comMode: ready, empty, error, denied.
let comMode = 'ready';
const comCircular = (id, o) => ({ id, title: 'Annual day', body: 'Annual day is on 14 December. Please send your child in the house colours.', summary: 'Annual day, 14 Dec', importance: 'normal', sendAt: null, channels: ['in_app'], audienceKind: 'everyone', audienceIds: [], status: 'draft', sentAt: null, reachedCount: 0, createdAt: '2026-12-01T04:30:00Z', updatedAt: '2026-12-01T04:30:00Z', ...o });
const comCirculars = [
  comCircular('cc1', {}),
  comCircular('cc2', { title: 'Fee reminder for term 2', importance: 'urgent', channels: ['in_app', 'email'], audienceKind: 'class_sections', audienceIds: ['m1', 'm2'], status: 'sent', sentAt: '2026-12-02T04:30:00Z', reachedCount: 412 }),
  comCircular('cc3', { title: 'Winter holiday notice', importance: 'important', status: 'scheduled', sendAt: '2026-12-20T03:30:00Z', audienceKind: 'roles', audienceIds: ['r2'] }),
];
const comMessages = [
  comCircular('im1', { title: '', body: 'Bus 4 is running 15 minutes late this morning.', importance: undefined, summary: undefined }),
  comCircular('im2', { title: 'Sports kit', body: 'Please send the sports kit on Friday.', channels: ['in_app', 'email'], status: 'sent', sentAt: '2026-12-02T04:30:00Z', reachedCount: 268, audienceKind: 'class_sections', audienceIds: ['m1'] }),
  comCircular('im3', { title: 'PTM reminder', body: 'Parent meeting on Saturday at 10 am.', status: 'scheduled', sendAt: '2026-12-18T03:30:00Z' }),
];
const comAlbum = (id, o) => ({ id, code: 'ALB-000041', title: 'Sports day 2026', category: 'Sports day', description: 'Track and field events.', eventName: 'Annual sports day', eventDate: '2026-11-14', endsOn: null, venue: 'School ground', audience: 'institute', tags: ['sports', 'house'], classIds: [], classNames: [], photoCount: 48, state: 'published', liveOn: '2026-11-15T04:30:00Z', createdByName: 'Asha Verma', createdAt: '2026-11-14T04:30:00Z', updatedAt: '2026-11-15T04:30:00Z', ...o });
const comAlbums = [
  comAlbum('al1', {}),
  comAlbum('al2', { code: 'ALB-000042', title: 'Class 5 science fair', category: 'Fair', eventDate: '2026-12-03', audience: 'classes', classIds: ['c1'], classNames: ['Class 5'], photoCount: 12, tags: [] }),
  comAlbum('al3', { code: 'ALB-000043', title: 'Staff picnic', category: null, eventDate: '2026-12-10', endsOn: '2026-12-11', audience: 'staff', photoCount: 0, state: 'draft', liveOn: null, tags: [] }),
];
const comGalleryPhotos = ['Relay race', 'Prize giving', null, 'Tug of war', 'The march past', null].map((caption, i) => ({ id: `ph${i + 1}`, albumId: 'al1', caption, contentType: 'image/jpeg', sizeBytes: 1200000, addedAt: '2026-11-15T04:30:00Z', addedByName: 'Asha Verma' }));
const comGalleryAlbum = (a) => ({ id: a.id, code: a.code, title: a.title, category: a.category, eventName: a.eventName, eventDate: a.eventDate, endsOn: a.endsOn, venue: a.venue, description: a.description, classNames: a.classNames, photoCount: a.photoCount, coverPhotoId: a.photoCount ? 'ph1' : null, state: a.state });
const comPhotoSvg = (n) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${['#c9d3e3', '#e4d9bf', '#cfdccf'][n % 3]}"/></svg>`)}`;
const comChannels = [{ code: 'in_app', label: 'In the app', available: true }, { code: 'email', label: 'Email', available: false }];
const comEmptyPage = { items: [], page: { number: 1, size: 25, total: 0 } };
let transportMode = 'ready';


let approvalsEmpty = false;
let notifMode = 'ready';
let parentMode = false;
// SLF follow-ups: a student account (personType student) that sees its own profile and attendance.
let studentMode = false;
// STF-01 and STF-02: the staff workspace on Home, and My profile with documents.
const staffWorkspace = { date: '2026-11-25', sections: [{ classSectionId: 'cs1', name: 'Class 5 A', students: 32, attendanceMarked: true }, { classSectionId: 'cs2', name: 'Class 6 B', students: 29, attendanceMarked: false }], approvalsWaiting: 3, absenceReports: { thisWeek: 2 }, notices: { unread: 1, latest: [{ id: 'n1', title: 'Staff meeting on Friday at 3 pm', createdAt: '2026-11-24T04:00:00Z' }, { id: 'n2', title: 'Term 2 timetable published', createdAt: '2026-11-22T04:00:00Z' }] } };
const staffProfile = { userId: 'u1', legalName: 'Asha Verma', loginEmail: 'asha.verma@springfield.edu.in', roles: ['Teacher', 'Class teacher'], staffType: null, employeeCode: null, joinedOn: null, preferredName: 'Asha', personalPhone: '9810012345', personalEmail: null, address: '14 Park Street, Pune 411001', emergencyContacts: [{ name: 'Ravi Verma', relation: 'Spouse', phone: '9810098765' }] };
const staffDocs = [{ id: 'd1', userId: 'u1', title: 'B.Ed. degree certificate', contentType: 'application/pdf', sizeBytes: 482000, uploadedAt: '2026-11-20T04:00:00Z', uploadedBy: 'Asha Verma' }, { id: 'd2', userId: 'u1', title: 'Aadhaar card', contentType: 'image/png', sizeBytes: 204800, uploadedAt: '2026-11-18T04:00:00Z', uploadedBy: 'Asha Verma' }];
const myPhoto = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#c9b79c"/><circle cx="32" cy="26" r="12" fill="#8a7458"/><rect x="12" y="42" width="40" height="22" rx="11" fill="#8a7458"/></svg>');
const studentProfile = { studentId: 'st1', name: 'Aarav Shah', registrationCode: 'STU-000231', relation: 'other', gender: 'male', dateOfBirth: '2011-07-14', admissionDate: '2019-04-02', status: 'active', enrollment: { yearName: '2026-27', className: 'Class 9', sectionName: 'B', rollNumber: '7' } };
// SLF-01 / SLF-03: a parent account with two children; the calendar answers for whichever month is asked.
const myChildren = [
  { studentId: 'k1', name: 'Kabir Mehta', registrationCode: 'STU-000101', relation: 'mother' },
  { studentId: 'k2', name: 'Meera Mehta', registrationCode: 'STU-000102', relation: 'mother' },
];
const myProfile = { ...myChildren[0], gender: 'male', dateOfBirth: '2016-03-01', admissionDate: '2021-04-05', status: 'active', enrollment: { yearName: '2026-27', className: 'Class 5', sectionName: 'A', rollNumber: '12' } };
// SLF-07: what Kabir owes (one fee overdue, one due later, one paid up) and his payments and declarations.
function myDues() {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  return [
    { scheduleId: 'fs1', scheduleName: 'Term 2 tuition', dueDate: day(-12), yearName: '2026-27', totalDue: 1845000 },
    { scheduleId: 'fs2', scheduleName: 'Term 3 tuition', dueDate: day(48), yearName: '2026-27', totalDue: 1750000 },
    { scheduleId: 'fs3', scheduleName: 'Term 1 tuition', dueDate: day(-90), yearName: '2026-27', totalDue: 0 },
  ];
}
const myPayments = [
  { id: 'mp1', ref: 'GW-4F2A9C01B7E3D655', studentId: 'k1', studentName: 'Kabir Mehta', scheduleName: 'Term 1 tuition', amount: 1750000, status: 'paid', checkoutUrl: null, failureReason: null, paidAt: '2026-07-08T05:42:00Z', receiptId: 'rc1', receiptNumber: 'RCP-000318', createdAt: '2026-07-08T05:40:00Z' },
  { id: 'mp2', ref: 'GW-91C0D2E4F6A8B013', studentId: 'k1', studentName: 'Kabir Mehta', scheduleName: 'Term 2 tuition', amount: 1845000, status: 'failed', checkoutUrl: null, failureReason: 'The bank declined the card.', paidAt: null, receiptId: null, receiptNumber: null, createdAt: '2026-11-02T10:15:00Z' },
];
const myDeclarations = [
  { id: 'md1', ackNo: 'ACK-000142', studentId: 'k1', studentName: 'Kabir Mehta', scheduleName: 'Annual day costume', amount: 120000, paidOn: '2026-10-14', method: 'upi', reference: 'UTR 4521 8890', status: 'awaiting_review', decisionNote: null, receiptId: null, receiptNumber: null, createdAt: '2026-10-14T08:00:00Z' },
  { id: 'md2', ackNo: 'ACK-000097', studentId: 'k1', studentName: 'Kabir Mehta', scheduleName: 'Admission kit', amount: 350000, paidOn: '2026-06-02', method: 'bank_transfer', reference: 'NEFT 22019', status: 'accepted', decisionNote: null, receiptId: 'rc2', receiptNumber: 'RCP-000207', createdAt: '2026-06-02T08:00:00Z' },
];
// SLF-02 Today and SLF-08 leave: Kabir's day, and his leave requests (one waiting a few days ahead, one decided each way).
const isoDay = (n) => new Date(Date.now() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
function myToday() {
  return {
    date: isoDay(0),
    student: studentMode ? { id: 'st1', name: 'Aarav Shah', className: 'Class 9 B' } : { id: 'k1', name: 'Kabir Mehta', className: 'Class 5 A' },
    attendance: { status: 'late', label: 'Late', tone: 'warning', note: 'Came in at 9:20 after the school bus broke down on the ring road.' },
    fees: studentMode ? null : { currency: 'INR', overdueTotal: 1845000, nextDue: { scheduleName: 'Term 3 tuition', dueOn: isoDay(48), amount: 1750000 } },
    notices: { unread: 2, latest: [{ id: 'nt1', title: 'Annual sports day: wear house colours on Friday', createdAt: ago(90) }, { id: 'nt2', title: 'Parent-teacher meeting moved to Saturday', createdAt: ago(60 * 26) }, { id: 'nt3', title: 'Winter uniform from 1 December', createdAt: ago(60 * 24 * 4) }] },
    events: [{ date: isoDay(1), title: 'Guru Nanak Jayanti', kind: 'holiday' }, { date: isoDay(4), title: 'Annual sports day', kind: 'event' }, { date: isoDay(9), title: 'Science exhibition', kind: 'event' }],
  };
}
const leaveRow = (id, code, from, to, reason, status, decisionNote = null) => ({ id, code, studentId: 'k1', studentName: 'Kabir Mehta', firstDayAway: isoDay(from), lastDayAway: isoDay(to), reason, status, decisionNote, requestedAt: ago(60 * 24 * Math.max(1, -from)), decidedAt: status === 'pending' ? null : ago(60 * 20) });
const myLeave = () => [
  leaveRow('lv1', 'ABS-000052', 3, 4, "Cousin's wedding in Jaipur", 'pending'),
  leaveRow('lv2', 'ABS-000047', -6, -6, 'Fever, resting at home on the doctor’s advice', 'approved', 'Get well soon.'),
  leaveRow('lv3', 'ABS-000039', -30, -28, 'Family trip', 'rejected', 'Unit tests are on these days. Please speak to the class teacher.'),
];
function myCalendar(month) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const st = { P: ['Present', 'present', '#177D53'], A: ['Absent', 'absent', '#CE272F'], L: ['Late', 'late', '#E7C99A'], H: ['Half day', 'half_day', '#1B63ED'] };
  const days = [];
  for (let d = 1; d <= last; d++) {
    const dow = new Date(y, m - 1, d).getDay();
    if (dow === 0 || dow === 6) continue;
    const k = d === 9 || d === 10 ? 'A' : d === 15 ? 'L' : d === 22 ? 'H' : 'P';
    days.push({ date: `${month}-${String(d).padStart(2, '0')}`, statusName: st[k][0], shortName: k, category: st[k][1], color: st[k][2], earlyCheckout: d === 17, note: null, leave: d === 9 || d === 10 ? 'approved' : null });
  }
  // Teacher notes on two marked days (whichever are weekdays this month), so "Notes from school" always shows.
  const noted = [days.find((x) => x.category === 'absent') ?? days[0], days.find((x) => x.category === 'late') ?? days[1]];
  noted[0].note = 'Fever, parent called the class teacher in the morning.';
  noted[1].note = 'Came in at 9:20 after the school bus broke down on the ring road.';
  const n = (c) => days.filter((x) => x.category === c).length;
  return {
    studentId: 'k1', month, days,
    absences: [{ code: 'ABS-000041', reason: 'Fever', firstDayAway: `${month}-09`, lastDayAway: `${month}-10`, stage: 'excused' }, { code: 'ABS-000044', reason: 'Family wedding', firstDayAway: `${month}-27`, lastDayAway: `${month}-27`, stage: 'reported' }],
    summary: { marked: days.length, present: n('present'), absent: n('absent'), late: n('late'), excused: 0, halfDay: n('half_day'), holiday: 0 },
  };
}
// SLF-04: one week of Kabir's class diary (Tuesday and Thursday written); SLF-05: his homework in every state.
function myDiary(weekOf) {
  const d = new Date(`${weekOf ?? isoDay(0)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const day = (i) => new Date(d.getTime() + i * 864e5).toISOString().slice(0, 10);
  const e = (id, o) => ({ id, subjectName: null, period: null, taught: null, homework: '', homeworkDue: null, familyNote: null, teacherName: null, ...o });
  const entries = {
    1: [
      e('de1', { homework: 'Cover the new notebooks in brown paper.', familyNote: 'Sports day practice starts Thursday. Please send the white kit.', teacherName: 'Ms Anjali Rao' }),
      e('de2', { subjectName: 'Mathematics', period: 2, taught: 'Fractions on a number line, and comparing fractions with the same denominator.', homework: 'Exercise 4.2, questions 1 to 6.', homeworkDue: day(3), teacherName: 'Mr Suresh Iyer' }),
      e('de3', { subjectName: 'English', period: 4, taught: 'Read "The Kite" aloud and discussed new words.', homework: 'Write five sentences using the new words.', homeworkDue: day(2), teacherName: 'Ms Anjali Rao' }),
    ],
    3: [e('de4', { subjectName: 'Environmental Studies', period: 3, taught: 'Plants around us: leaves and their shapes.', homework: 'Bring three different leaves for the class chart.', homeworkDue: day(4), teacherName: 'Ms Farah Khan' })],
  };
  return { weekOf: day(0), days: Array.from({ length: 7 }, (_, i) => ({ date: day(i), entries: entries[i] ?? [] })) };
}
const myHomework = [
  { id: 'as1', title: 'Essay: a rainy day in my town', subjectName: 'English', dueOn: isoDay(2), allowLate: true, allowChanges: true, submission: null, instructions: 'Write about 200 words. Describe what you saw, heard and smelled. Use at least three of this week\'s new words.' },
  { id: 'as2', title: 'Exercise 4.2, fractions', subjectName: 'Mathematics', dueOn: isoDay(-1), allowLate: true, allowChanges: true, submission: null, instructions: 'Questions 1 to 6. Show each step.' },
  { id: 'as3', title: 'Leaf chart', subjectName: 'Environmental Studies', dueOn: isoDay(-3), allowLate: false, allowChanges: true, submission: { status: 'submitted', submittedAt: new Date(Date.now() - 4 * 864e5).toISOString(), late: false, score: null, maxScore: 10, feedback: null, text: 'Neem, peepal and mango leaves, pressed and labelled.' }, instructions: null },
  { id: 'as4', title: 'Map of the rivers of India', subjectName: 'Social Studies', dueOn: isoDay(-9), allowLate: true, allowChanges: false, submission: { status: 'reviewed', submittedAt: new Date(Date.now() - 8 * 864e5).toISOString(), late: true, score: 8, maxScore: 10, feedback: 'Neat labels. The Godavari should start in Maharashtra; check the source again.', text: 'Ganga, Yamuna, Godavari, Krishna, Narmada and Kaveri marked on the outline map.' }, instructions: 'Mark six rivers on the outline map and label their sources.' },
];
function myAssignments(status) {
  return myHomework.filter((a) => (status === 'due' ? !a.submission : status === 'submitted' ? a.submission : true)).map(({ instructions: _, ...a }) => a);
}
let handoverDenied = false;
let approvalsForbidden = false;
const approval = (id, o) => ({ id, typeKey: 'fee.concession', typeTitle: 'Fee concession', subjectId: 's1', summary: '', amount: null, requesterId: 'u9', requesterName: 'Ravi Nair', status: 'pending', currentStep: 2, stepCount: 3, stepName: 'Principal', createdAt: ago(60 * 50), decidedAt: null, ...o });
const approvalInbox = [
  approval('ap1', { summary: 'Sibling concession for Kabir Kumar, Class 5 A, term 2', amount: 12500 }),
  approval('ap2', { typeKey: 'student.transfer', typeTitle: 'Transfer certificate', summary: 'Ishaan Verma, Class 8 B: family relocating to Pune', currentStep: 1, stepName: 'Registrar', requesterName: 'Neha Verma', createdAt: ago(60 * 5) }),
  approval('ap7', { typeTitle: 'Fee concession', summary: 'Sibling concession for Aarav Joshi, Class 2 B', amount: 8000, currentStep: 2, stepName: 'Principal', requesterName: 'Neha Verma', createdAt: ago(60 * 3), delegatedFromId: 'u8', delegatedFromName: 'Dr. Sunita Iyer' }),
  approval('ap3', { typeKey: 'fee.waiver', typeTitle: 'Late fee waiver', summary: 'Diya Singh, Class 3 A: bank holiday delayed the payment', amount: 600, currentStep: 1, stepCount: 2, stepName: 'Accountant', requesterName: 'Priya Sharma', createdAt: ago(25) }),
];
const approvalMine = [
  approval('ap4', { summary: 'Hardship concession for Anaya Kumar', amount: 18000, currentStep: 1, stepName: 'Accountant', requesterName: 'Asha Verma' }),
  approval('ap5', { typeTitle: 'Late fee waiver', summary: 'Meera Iyer, Class 5 B', amount: 450, status: 'approved', currentStep: 2, stepCount: 2, stepName: 'Principal', requesterName: 'Asha Verma', createdAt: ago(60 * 24 * 9), decidedAt: ago(60 * 24 * 7) }),
  approval('ap6', { summary: 'Concession for Rahul Mehta', amount: 9000, status: 'rejected', currentStep: 1, stepName: 'Accountant', requesterName: 'Asha Verma', createdAt: ago(60 * 24 * 20), decidedAt: ago(60 * 24 * 18) }),
];
const ahead = (ms) => new Date(Date.now() + ms).toISOString();
const handoverBase = { delegatorId: 'u1', delegatorName: 'Asha Verma', delegateId: 'u5', delegateName: 'Kavita Rao', typeKeys: null, endedAt: null, createdAt: ago(60 * 24 * 2), reason: '' };
const handoversGiven = [
  { ...handoverBase, id: 'd1', startsAt: ago(60 * 24 * 2), endsAt: ahead(5 * 864e5), reason: 'Away at a conference in Hyderabad', status: 'active' },
  { ...handoverBase, id: 'd2', delegateName: 'Meena Das', startsAt: ago(60 * 24 * 40), endsAt: ago(60 * 24 * 30), typeKeys: ['fee.concession', 'fee.waiver'], status: 'expired', reason: 'Medical leave' },
  { ...handoverBase, id: 'd3', delegateName: 'Sunil Bose', startsAt: ago(60 * 24 * 20), endsAt: ago(60 * 24 * 10), endedAt: ago(60 * 24 * 18), status: 'ended' },
];
const handoversReceived = [
  { ...handoverBase, id: 'r1', delegatorId: 'u8', delegatorName: 'Dr. Sunita Iyer', delegateId: 'u1', delegateName: 'Asha Verma', startsAt: ago(60 * 24), endsAt: ahead(6 * 864e5), reason: 'Leave until the 30th', status: 'active' },
];
const approvalDetail = {
  ...approvalInbox[0], canDecide: true, canCancel: false,
  steps: [
    { step: 1, name: 'Accountant', status: 'approved', decidedBy: 'Meera Iyer', decidedAt: ago(60 * 40) },
    { step: 2, name: 'Principal', status: 'pending', decidedBy: null, decidedAt: null },
    { step: 3, name: 'Chairperson', status: 'pending', decidedBy: null, decidedAt: null },
  ],
  events: [
    { step: null, actorId: 'u9', actorName: 'Ravi Nair', action: 'submitted', comment: 'Single parent with two children in the school. Income certificate attached to the fee record.', createdAt: ago(60 * 50) },
    { step: 1, actorId: 'u3', actorName: 'Meera Iyer', action: 'approved', comment: 'Documents checked and found in order.', createdAt: ago(60 * 40) },
    { step: 1, actorId: 'u5', actorName: 'Kavita Rao', action: 'approved', comment: 'Second check done while Dr. Iyer is away.', createdAt: ago(60 * 30), onBehalfOfId: 'u8', onBehalfOfName: 'Dr. Sunita Iyer' },
  ],
};

// Assignments and submissions (ASG-02, ASG-03). asgMode: off (other screens), ready, empty, error, teacher, denied.
let asgMode = 'off';
const asgPerms = [...['asg.assignments', 'asg.assignment_submissions'].flatMap((r) => ['view', 'create', 'edit', 'delete'].map((a) => `${r}.${a}`)), 'asg.assignment_insights.view'];
const asgSections = [
  { id: 'cs1', yearId: 'y1', yearName: '2026-27', classId: 'c5', className: 'Class 5', sectionId: 'sa', sectionName: 'A' },
  { id: 'cs2', yearId: 'y1', yearName: '2026-27', classId: 'c5', className: 'Class 5', sectionId: 'sb', sectionName: 'B' },
  { id: 'cs3', yearId: 'y1', yearName: '2026-27', classId: 'c6', className: 'Class 6', sectionId: 'sa', sectionName: 'A' },
];
const asgItem = (n, o) => ({ id: `as${n}`, code: `ASG-00004${n}`, classSectionId: 'cs1', yearId: 'y1', yearName: '2026-27', className: 'Class 5', sectionName: 'A', subjectId: 'sub1', subjectName: 'Mathematics', teacherId: 'u2', teacherName: 'Ravi Nair', title: 'Fractions worksheet', assignmentType: 'homework', instructions: 'Pages 42 and 43.', assignedOn: '2026-07-01', dueOn: '2026-07-08', maxScore: 10, allowLate: true, allowChanges: false, lifecycle: 'published', submissionCount: 28, status: 'active', createdAt: '2026-07-01T05:00:00Z', updatedAt: '2026-07-01T05:00:00Z', ...o });
const asgItems = [
  asgItem(5, {}),
  asgItem(6, { title: 'Water cycle model', subjectName: 'Environmental studies', assignmentType: 'project', dueOn: '2026-07-20', maxScore: 25.5, lifecycle: 'draft', submissionCount: 0, classSectionId: 'cs2', sectionName: 'B' }),
  asgItem(4, { title: 'Hindi dictation', subjectName: 'Hindi', assignmentType: 'classwork', dueOn: '2026-06-28', maxScore: null, lifecycle: 'closed', submissionCount: 31, className: 'Class 6', classSectionId: 'cs3' }),
];
const asgSub = (n, o) => ({ id: `sub${n}`, assignmentId: 'as5', assignmentCode: 'ASG-000045', assignmentTitle: 'Fractions worksheet', dueOn: '2026-07-08', classSectionId: 'cs1', yearId: 'y1', yearCode: '2026-27', studentId: `st${n}`, registrationCode: `R-10${n}`, studentName: 'Diya Singh', submittedOn: '2026-07-07', late: false, reference: 'Notebook page 12', obtainedScore: 8.5, stage: 'reviewed', remarks: null, createdAt: '2026-07-07T05:00:00Z', updatedAt: '2026-07-07T05:00:00Z', ...o });
const asgSubs = [asgSub(1, {}), asgSub(2, { studentName: 'Kabir Iyer', submittedOn: '2026-07-10', late: true, obtainedScore: 6.25, stage: 'submitted', reference: null }), asgSub(3, { studentName: 'Aarav Sharma', obtainedScore: null, stage: 'returned', remarks: 'Show the working.' })];
// Assignment insights (ASG-01): rates in basis points, null when there is nothing to divide.
const asgFig = (assignments, recipients, submitted, late, pendingReview, scored, averageScoreBp) => ({ assignments, recipients, submitted, late, pendingReview, scored, submissionBp: recipients ? Math.floor((submitted * 10000) / recipients) : null, averageScoreBp });
const asgDash = () => {
  const teacher = asgMode === 'teacher';
  const sections = [
    { id: 'cs1', name: 'Class 5 A', figures: asgFig(6, 192, 171, 12, 9, 120, 7425) },
    ...(teacher ? [] : [{ id: 'cs2', name: 'Class 5 B', figures: asgFig(5, 150, 118, 20, 14, 64, 6610) }]),
    { id: 'cs3', name: 'Class 6 A', figures: asgFig(4, 124, 96, 4, 0, 0, null) },
  ];
  const total = (k) => sections.reduce((n, x) => n + x.figures[k], 0);
  const figures = asgMode === 'empty' ? asgFig(0, 0, 0, 0, 0, 0, null) : asgFig(total('assignments'), total('recipients'), total('submitted'), total('late'), total('pendingReview'), total('scored'), teacher ? 7425 : 7083);
  const progress = (n, title, cls, sec, subject, due, f, lifecycle = 'published') => ({ id: `as${n}`, code: `ASG-00004${n}`, title, dueOn: due, lifecycle, className: cls, sectionName: sec, subjectName: subject, teacherName: 'Ravi Nair', figures: f });
  return {
    yearId: 'y1', yearName: '2026-27', from: null, to: null, figures,
    byClassSection: asgMode === 'empty' ? [] : sections,
    bySubject: asgMode === 'empty' ? [] : [{ id: 'sub1', name: 'Mathematics', figures: asgFig(8, 250, 214, 18, 11, 150, 7310) }, { id: 'sub2', name: 'Hindi', figures: asgFig(4, 124, 96, 4, 0, 0, null) }],
    // A-39 (d): drafts per teacher for school-wide viewers only; a teacher limited to sections gets null
    byTeacher: asgMode === 'empty' ? [] : teacher ? [{ id: 'u2', name: 'Ravi Nair', figures: asgFig(10, 316, 267, 16, 9, 120, 7425), drafts: null }] : [{ id: 'u5', name: 'Meera Iyer', figures: asgFig(0, 0, 0, 0, 0, 0, null), drafts: 3 }, { id: 'u2', name: 'Ravi Nair', figures: asgFig(10, 316, 267, 16, 9, 120, 7425), drafts: 2 }],
    recent: asgMode === 'empty' ? [] : [progress(5, 'Fractions worksheet', 'Class 5', 'A', 'Mathematics', '2026-07-08', asgFig(1, 32, 28, 3, 2, 26, 8120)), progress(4, 'Hindi dictation', 'Class 6', 'A', 'Hindi', '2026-06-28', asgFig(1, 31, 31, 0, 0, 0, null), 'closed')],
  };
};
const asgTrend = () => ({ yearId: 'y1', yearName: '2026-27', months: asgMode === 'empty' ? [] : [['2026-04', 2, 64, 60], ['2026-05', 3, 96, 81], ['2026-06', 4, 128, 97], ['2026-07', 6, 182, 147], ['2026-08', 0, 0, 0]].filter((m) => m[1] > 0).map(([id, a, r, sub]) => ({ id, name: id, figures: asgFig(a, r, sub, 3, 2, sub - 10, 7100) })) });
const asgAccess = () => ({
  user: { id: asgMode === 'teacher' ? 'u2' : 'u1', name: asgMode === 'teacher' ? 'Ravi Nair' : 'Asha Verma', tier: 'tenant' }, tenant: { id: 't1', name: 'Springfield Public School', brand: { primary: '#1F3A5F' }, modules: ['aca', 'stu', 'iam', 'wfl', 'asg'] },
  permissions: asgMode === 'denied' ? ['aca.classes.view'] : [...permissions, ...asgPerms],
  scopes: asgMode === 'teacher' ? { 'asg.assignments': ['class_section:cs1', 'class_section:cs3'], 'asg.assignment_submissions': ['class_section:cs1', 'class_section:cs3'], 'asg.assignment_insights': ['class_section:cs1', 'class_section:cs3'] } : {},
  fieldMasks: {}, workspace: { home: 'admin', navigation: nav }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
});
function asgRoute(path, json) {
  const list = (items) => (asgMode === 'error' ? json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' }) : json(200, { items: asgMode === 'empty' ? [] : items, page: { number: 1, size: 25, total: asgMode === 'empty' ? 0 : items.length } }));
  if (path === '/me/access') return json(200, asgAccess());
  if (path === '/assignments') return list(asgMode === 'teacher' ? asgItems.filter((a) => a.classSectionId !== 'cs2') : asgItems);
  if (path === '/assignment-submissions') return list(asgSubs);
  if (path === '/class-section-mappings') return json(200, { items: asgSections, page: { number: 1, size: 200, total: 3 } });
  if (path === '/subjects') return json(200, { items: [{ id: 'sub1', name: 'Mathematics' }, { id: 'sub2', name: 'Hindi' }], page: { number: 1, size: 200, total: 2 } });
  if (path === '/academic-years') return json(200, { items: [{ id: 'y1', name: '2026-27' }], page: { number: 1, size: 200, total: 1 } });
  if (path === '/assignment-insights/dashboard') return asgMode === 'error' ? json(500, { code: 'internal', detail: 'The figures could not be loaded. Please try again.' }) : json(200, asgDash());
  if (path === '/assignment-insights/trend') return asgMode === 'error' ? json(500, { code: 'internal' }) : json(200, asgTrend());
  return null;
}

// Year rollover (TEN-01)
let rolloverMode = 'off';

// Certificate and print templates (CRT-03, CRT-05). Template text is plain text; the mock row carries markup on purpose
// so the screenshot shows it printed as text.
let crtMode = 'ready';
const crtPh = (name, label, example) => ({ name, label, example });
const certPlaceholders = [crtPh('student.name', "Student's full name", 'Aarav Sharma'), crtPh('student.registrationCode', 'Registration code', 'REG-2024-0117'), crtPh('student.dateOfBirth', 'Date of birth', '14 Mar 2014'), crtPh('student.className', 'Class', 'Class 6'), crtPh('student.sectionName', 'Section', 'A'), crtPh('guardian.names', 'Parents or guardians', 'Ramesh Sharma (Father)'), crtPh('year.name', 'Academic year', '2026-27'), crtPh('school.name', 'School name', 'Demo Public School'), crtPh('certificate.issuedOn', 'Date of issue', '02 Dec 2026')];
const receiptTokens = [crtPh('school.name', 'School name', 'Demo Public School'), crtPh('receipt.number', 'Receipt number', 'RCT-000245'), crtPh('receipt.paidOn', 'Date paid', '02 Dec 2026'), crtPh('receipt.total', 'Total paid', '₹12,500.00'), crtPh('student.name', "Student's full name", 'Aarav Sharma')];
const certTemplates = [
  { id: 'ct1', code: 'BON', title: 'Bonafide certificate', signedBy: 'Principal', printQr: true, salutation: 'To whom it may concern', description: 'For bank, passport and scholarship forms.', body: 'This is to certify that {{student.name}} is a bonafide student of {{school.name}} in {{student.className}} for {{year.name}}.', status: 'active' },
  { id: 'ct2', code: 'CHR', title: 'Character certificate', signedBy: 'Principal', printQr: false, salutation: null, description: '<b>Not bold</b>: shown as typed', body: '{{student.name}} bore a good moral character.', status: 'inactive' },
];
const printTemplates = [
  { id: 'pt1', code: 'RCPT', documentKind: 'fee_receipt', title: 'Fee receipt', note: 'Fees once paid are not refunded.', noteOnlyWhenApplies: false, signedBy: 'Cashier', perPage: 2, footerNote: 'Thank you, {{student.name}}.', description: null, isDefault: true, printQr: true, status: 'active' },
  { id: 'pt2', code: 'TC', documentKind: 'transfer_certificate', title: 'Transfer certificate', note: null, noteOnlyWhenApplies: false, signedBy: 'Principal', perPage: 1, footerNote: null, description: 'School copy kept in the register.', isDefault: true, printQr: false, status: 'active' },
];
// Report card templates (CRT-04): one class-specific template and one for every class and any term.
const rcTemplate = (o) => ({ id: 'rc1', code: 'T1-VI', title: 'Term 1 report card', classId: 'c6', classCode: 'VI', termIds: ['at1'], termCodes: ['T1'], showAttendance: true, showGradeLegend: true, showStudentPhoto: true, showBoardLogo: false, signatures: ['class_teacher', 'principal', 'parent'], classTeacherBlankLine: true, printDigitalSignatures: false, footerNote: null, description: null, marksHeading: 'Scholastic areas', coScholasticHeading: 'Co-scholastic areas', nonScholasticHeading: null, status: 'active', ...o });
const rcTemplates = [rcTemplate({}), rcTemplate({ id: 'rc2', code: 'ANNUAL', title: 'Annual report card', classId: null, classCode: null, termIds: [], termCodes: [], status: 'inactive' })];
const rcTerms = [{ id: 'at1', yearId: 'y1', yearName: '2026-27', code: 'T1', title: 'Term 1' }, { id: 'at2', yearId: 'y1', yearName: '2026-27', code: 'T2', title: 'Term 2' }, { id: 'at3', yearId: 'y2', yearName: '2027-28', code: 'T1', title: 'Term 1' }];
const rcSigners = [{ code: 'class_teacher', label: 'Class teacher' }, { code: 'principal', label: 'Principal' }, { code: 'parent', label: 'Parent or guardian' }, { code: 'exam_controller', label: 'Examination controller' }];
const crtPage = (items) => ({ items: crtMode === 'empty' ? [] : items, page: { number: 1, size: 25, total: crtMode === 'empty' ? 0 : items.length } });
const rollYear = (id, code, name, start, end, cur) => ({ id, code, name, startDate: start, endDate: end, isCurrent: cur, status: 'active' });
const rollY1 = rollYear('y1', '2026-27', '2026-27', '2026-04-01', '2027-03-31', true);
const rollY2 = rollYear('y2', '2027-28', '2027-28', '2027-04-01', '2028-03-31', false);
const rollStep = (id, title, description, o) => ({ id, title, description, defaultOn: true, irreversible: false, sourceCount: 2, targetCount: 0, ...o });
const rollChecklist = () => ({
  from: rollY1, to: rollY2, shift: { mode: 'years', years: 1, days: 0 }, promotions: { sections: 6, promoted: 2 },
  notes: ['Elective groups, textbooks and chapters are not tied to an academic year, so there is nothing to copy; they carry over as they are.', 'Students are not moved here. Promote each class section on the Promotions screen once the new year has its class sections.'],
  steps: [
    rollStep('terms', 'Terms', 'Copy each term with its dates moved into the new year. A term is refused when its moved dates fall outside the new year or overlap a term it already has.', { sourceCount: 3, lastRun: { id: 'r0', ranAt: '2026-11-22T05:00:00Z', runByName: 'Asha Verma', createdCount: 3, existingCount: 0, skippedCount: 0, conflictCount: 0, reviewCount: 0 } }),
    rollStep('class_sections', 'Class sections', 'Map the same sections to the same classes, with their capacity and room. Do this before the subject mappings and before promoting students.', { sourceCount: 24 }),
    rollStep('subject_classes', 'Class subjects', 'Map the same subjects to the same classes (and sections). A subject set for one section needs that section mapped to the class in the new year first.', { sourceCount: 112 }),
    rollStep('holidays', 'Holidays', 'Copy the holidays with dates moved by the year shift. Festival dates change every year, so public, regional and restricted holidays are marked for you to review. Holidays that repeat every year are not copied; they already apply.', { sourceCount: 18 }),
    rollStep('calendar_events', 'Calendar events', 'Copy the academic calendar events with dates moved by the year shift. Off by default: events are usually planned afresh.', { defaultOn: false, sourceCount: 9 }),
    rollStep('make_current', 'Make the new year current', 'Switch the institute to the new year. Attendance, fees, admissions and every screen that defaults to the current year start using it at once. Needs terms and class sections in the new year.', { defaultOn: false, irreversible: true, sourceCount: 0 }),
  ],
});
const rollItem = (label, status, o) => ({ label, status, reason: '', message: '', detail: '', review: false, ...o });
const rollResult = (step, o) => ({ step, dryRun: false, fromYearId: 'y1', toYearId: 'y2', createdCount: 0, existingCount: 0, skippedCount: 0, conflictCount: 0, reviewCount: 0, items: [], itemsTruncated: false, warnings: [], blockers: [], shift: { mode: 'years', years: 1, days: 0 }, runId: 'run1', ranAt: '2026-11-24T05:00:00Z', ...o });
const rollPreviews = {
  terms: rollResult('terms', { dryRun: true, runId: null, ranAt: null, createdCount: 2, conflictCount: 1, items: [
    rollItem('T3 · Third term', 'conflict', { reason: 'outside_year', message: 'The moved dates fall outside 2027-28 (2027-04-01 to 2028-03-31).', detail: '2027-01-01 to 2027-04-15 becomes 2028-01-01 to 2028-04-15' }),
    rollItem('T1 · First term', 'create', { detail: '2026-04-01 to 2026-09-30 becomes 2027-04-01 to 2027-09-30' }),
    rollItem('T2 · Second term', 'create', { detail: '2026-10-01 to 2026-12-31 becomes 2027-10-01 to 2027-12-31' }),
  ] }),
  holidays: rollResult('holidays', { dryRun: true, runId: null, ranAt: null, createdCount: 14, existingCount: 1, skippedCount: 3, reviewCount: 9, items: [
    rollItem('Diwali', 'create', { review: true, detail: '2026-11-08 to 2026-11-09 becomes 2027-11-08 to 2027-11-09', message: 'The date of a public holiday may change from year to year. Check it.' }),
    rollItem('Republic Day', 'create', { review: true, detail: '2027-01-26 to 2027-01-26 becomes 2028-01-26 to 2028-01-26', message: 'The date of a public holiday may change from year to year. Check it.' }),
    rollItem("Founders' Day", 'create', { detail: '2026-08-15 to 2026-08-15 becomes 2027-08-15 to 2027-08-15' }),
    rollItem('Labour Day', 'skipped', { reason: 'recurring_annual', message: 'This holiday repeats every year, so it already applies to 2027-28.' }),
    rollItem('Summer break', 'exists', { message: 'This holiday is already in 2027-28 on the moved dates.' }),
  ] }),
  make_current: rollResult('make_current', { dryRun: true, runId: null, ranAt: null, createdCount: 1, items: [rollItem('Make 2027-28 the current year', 'create', { detail: 'The current year changes from 2026-27 to 2027-28.' })],
    warnings: ['4 of 6 class sections with students in 2026-27 have not been promoted into 2027-28 yet.', '2027-28 starts on 2027-04-01, which is still ahead.'] }),
};
const rollHistory = [
  { id: 'h3', fromYearId: 'y1', fromYearName: '2026-27', toYearId: 'y2', toYearName: '2027-28', step: 'make_current', status: 'failed', createdCount: 0, existingCount: 0, skippedCount: 0, conflictCount: 0, reviewCount: 0, warnings: [], error: 'Blocked: 2027-28 has no class sections. Run the class sections step or map them first.', runByName: 'Asha Verma', ranAt: '2026-11-24T05:10:00Z' },
  { id: 'h2', fromYearId: 'y1', fromYearName: '2026-27', toYearId: 'y2', toYearName: '2027-28', step: 'holidays', status: 'completed', createdCount: 14, existingCount: 1, skippedCount: 3, conflictCount: 0, reviewCount: 9, warnings: [], error: null, runByName: 'Asha Verma', ranAt: '2026-11-24T05:05:00Z' },
  { id: 'h1', fromYearId: 'y1', fromYearName: '2026-27', toYearId: 'y2', toYearName: '2027-28', step: 'terms', status: 'completed', createdCount: 3, existingCount: 0, skippedCount: 0, conflictCount: 0, reviewCount: 0, warnings: [], error: null, runByName: 'Asha Verma', ranAt: '2026-11-22T05:00:00Z' },
];

async function mockApi(page, signedIn, mfa) {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'X-Access-Version': '1' } });
    const tokens = { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false };
    if (path === '/auth/refresh') return signedIn ? json(200, tokens) : json(400, { code: 'validation_failed' });
    if (path === '/auth/login' && mfa) return json(202, { mfaRequired: mfa, challengeToken: 'ch-1', expiresAt: new Date(Date.now() + 6e5).toISOString() });
    if (path === '/auth/mfa/setup') return json(200, { secret: 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP', otpauthUri: 'otpauth://totp/Shikshit:asha.verma?secret=JBSWY3DPEHPK3PXP' });
    if (path === '/me/mfa') return json(200, { enabled: true, required: true, recoveryCodesLeft: 9 });
    if (path === '/auth/login') return json(401, { code: 'invalid_credentials', detail: 'Incorrect username or password.' });
    if (path === '/auth/support-visit') return json(200, { accessToken: 'visit1', accessTokenExpiresAt: new Date(Date.now() + 18e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 18e5).toISOString(), mustChangePassword: false });
    if (path === '/me/access' && route.request().headers()['authorization'] === 'Bearer visit1')
      return json(200, { user: { id: 'p1', name: 'Rohan Mehta', tier: 'tenant' }, tenant: { id: 't1', name: 'Springfield Public School', brand: { primary: '#1F3A5F' }, modules: ['onb', 'aca', 'stu', 'iam'] }, visit: { by: 'Rohan Mehta', reason: 'Fees report shows the wrong total for class 5', expiresAt: new Date(Date.now() + 18e5).toISOString() }, permissions: permissions.filter((p) => p.endsWith('.view')), scopes: {}, fieldMasks: {}, workspace: { home: 'admin', navigation: nav }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 0 });
    if (asgMode !== 'off') {
      const r = asgRoute(path, json);
      if (r) return r;
    }
    if (path === '/me/access' && parentMode)
      return json(200, { user: { id: 'g1', name: 'Priya Mehta', tier: 'tenant' }, tenant: { id: 't1', name: 'Springfield Public School', brand: { primary: '#1F3A5F' }, modules: ['stu', 'att', 'iam', 'fee'] }, permissions: [], scopes: {}, fieldMasks: {}, workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'profile', label: 'Profile', order: 99 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1 });
    if (path === '/me/access' && studentMode)
      return json(200, { user: { id: 'su1', name: 'Aarav Shah', tier: 'tenant', personType: 'student', studentId: 'st1' }, tenant: { id: 't1', name: 'Springfield Public School', brand: { primary: '#1F3A5F' }, modules: ['stu', 'att', 'iam', 'slf'] }, permissions: [], scopes: {}, fieldMasks: {}, workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'profile', label: 'Profile', order: 99 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1 });
    if (path === '/me/children' && parentMode) return json(200, { items: myChildren });
    if (path.startsWith('/me/children/') && path.endsWith('/profile')) return json(200, studentMode ? studentProfile : myProfile);
    if (path.startsWith('/me/children/') && path.endsWith('/photo')) return json(200, { url: myPhoto, expiresAt: new Date(Date.now() + 3e5).toISOString() });
    if (path === '/me/workspace') return json(200, staffWorkspace);
    if (path === '/me/profile') return json(200, staffProfile);
    if (path === '/me/documents') return json(200, { items: staffDocs });
    if (path === '/me/attendance-calendar') return json(200, myCalendar(new URL(route.request().url()).searchParams.get('month')));
    if (path === '/me/fee-dues') return json(200, { currency: 'INR', items: myDues() });
    if (path === '/me/fee-payments') return json(200, { items: myPayments });
    if (path === '/me/fee-declarations') return json(200, { items: myDeclarations });
    if (path === '/me/diary') return json(200, myDiary(new URL(route.request().url()).searchParams.get('weekOf')));
    if (path === '/me/assignments') return json(200, { items: myAssignments(new URL(route.request().url()).searchParams.get('status')) });
    if (path.startsWith('/me/assignments/')) return json(200, myHomework.find((a) => a.id === path.split('/')[3]) ?? myHomework[0]);
    if (path === '/me/today') return json(200, myToday());
    if (path === '/me/leave-requests') return json(200, { items: studentMode ? [] : myLeave() });
    if (path === '/me/access')
      return json(200, { user: { id: 'u1', name: 'Asha Verma', tier: 'tenant' }, tenant: { id: 't1', name: 'Springfield Public School', brand: { primary: '#1F3A5F' }, modules: ['onb', 'aca', 'adm', 'stu', 'iam', 'wfl', 'ten', 'fee', 'att', 'trn', 'stf', 'exm', 'com', ...(crtMode === 'nomodule' ? [] : ['crt'])].filter((m) => transportMode !== 'no-trn' || m !== 'trn') }, permissions: comMode === 'denied' ? permissions.filter((x) => !x.startsWith('com.')) : comMode === 'denied-iam' ? permissions.filter((x) => !x.startsWith('iam.institute_settings.')) : transportMode === 'no-access' ? permissions.filter((x) => !x.startsWith('trn.transport_route_') && !x.startsWith('fee.transport_fees.')) : permissions, scopes: {}, fieldMasks: {}, workspace: { home: 'admin', navigation: nav }, mobile: { tabs: [], features: [] }, approvals: { canApprove: ['fee.concession', 'student.transfer'] }, version: 1 });
    if (rolloverMode !== 'off' && path === '/academic-years') return json(200, { items: rolloverMode === 'nonext' ? [rollY1] : [rollY1, rollY2], page: { number: 1, size: 200, total: 2 } });
    if (rolloverMode !== 'off' && path === '/year-rollover/checklist') return json(200, rollChecklist());
    if (rolloverMode !== 'off' && path === '/year-rollover/history') return json(200, { items: rolloverMode === 'empty' ? [] : rollHistory, page: { number: 1, size: 25, total: rolloverMode === 'empty' ? 0 : rollHistory.length } });
    if (rolloverMode !== 'off' && path.startsWith('/year-rollover/steps/') && path.endsWith('/preview')) return json(200, rollPreviews[path.split('/')[3]] ?? rollResult(path.split('/')[3], { dryRun: true, runId: null, ranAt: null, createdCount: 2 }));
    if (rolloverMode !== 'off' && path.startsWith('/year-rollover/steps/') && path.endsWith('/run')) {
      const step = path.split('/')[3];
      if (rolloverMode === 'failed' && step === 'class_sections') return json(500, { code: 'internal', detail: 'Something went wrong. Please try again.' });
      return json(200, step === 'holidays' ? rollResult(step, { createdCount: 14, existingCount: 1, skippedCount: 3, reviewCount: 9 }) : step === 'terms' ? rollResult(step, { createdCount: 2, conflictCount: 1, items: rollPreviews.terms.items.slice(0, 1) }) : rollResult(step, { createdCount: step === 'make_current' ? 1 : 24, warnings: step === 'class_sections' ? ['2 mappings were copied without a room because the room no longer exists.'] : [] }));
    }
    if (path === '/me/notifications') {
      if (notifMode === 'denied') return json(403, { code: 'read_only_visit', detail: 'Read-only visit.' });
      if (notifMode === 'error') return json(500, { code: 'internal', detail: 'Something went wrong.' });
      const items = notifMode === 'empty' ? [] : notifications;
      return json(200, { items, page: { number: 1, size: 20, total: items.length }, unreadCount: items.filter((n) => !n.readAt).length });
    }
    if (path.startsWith('/me/notifications/')) return route.fulfill({ status: 204 });
    if (path === '/approvals' && approvalsForbidden) return json(403, { code: 'permission_denied', detail: 'No access.' });
    if (path === '/approvals') return json(200, { items: approvalsEmpty ? [] : approvalInbox, page: { number: 1, size: 20, total: approvalsEmpty ? 0 : approvalInbox.length } });
    if (path === '/approvals/mine') return json(200, { items: approvalsEmpty ? [] : approvalMine, page: { number: 1, size: 20, total: approvalsEmpty ? 0 : approvalMine.length } });
    if (path === '/approvals/delegations' && route.request().method() === 'POST') return handoverDenied ? json(403, { code: 'forbidden', detail: 'Not allowed.' }) : json(201, handoversGiven[0]);
    if (path === '/approvals/delegations') return json(200, { given: approvalsEmpty ? [] : handoversGiven, received: approvalsEmpty ? [] : handoversReceived });
    if (path.startsWith('/approvals/')) return json(200, approvalDetail);
    if (path === '/scope-assignments') return json(200, { items: [
      { id: 'a1', userId: 'u2', userName: 'Ravi Nair', scopeType: 'class_section', scopeRef: 'c1', label: 'Class 5 A (2026-27)', startsAt: '2026-06-01T00:00:00Z', endsAt: null, createdAt: '' },
      { id: 'a2', userId: 'u2', userName: 'Ravi Nair', scopeType: 'class_section', scopeRef: 'c2', label: 'Class 5 B (2026-27)', startsAt: '2026-06-01T00:00:00Z', endsAt: '2027-03-31T00:00:00Z', createdAt: '' },
      { id: 'a3', userId: 'u3', userName: 'Priya Sharma', scopeType: 'class_section', scopeRef: 'c3', label: 'Class 8 A (2026-27)', startsAt: '2026-06-01T00:00:00Z', endsAt: null, createdAt: '' },
    ] });
    if (path === '/platform/auth/refresh') return signedIn ? json(200, tokens) : json(400, { code: 'validation_failed' });
    if (path === '/platform/me') return json(200, { id: 'p1', email: 'ops@shikshit.app', name: 'Rohan Mehta' });
    if (path === '/platform/users') return json(200, { items: [
      { id: 'p1', email: 'ops@shikshit.app', name: 'Rohan Mehta', status: 'active', mfaEnabled: true, lastLoginAt: '2026-11-22T08:00:00Z', createdAt: '' },
      { id: 'p2', email: 'meera@shikshit.app', name: 'Meera Iyer', status: 'active', mfaEnabled: true, lastLoginAt: '2026-11-20T08:00:00Z', createdAt: '' },
      { id: 'p3', email: 'kabir@shikshit.app', name: 'Kabir Rao', status: 'invited', mfaEnabled: false, lastLoginAt: null, createdAt: '' },
      { id: 'p4', email: 'anita@shikshit.app', name: 'Anita Das', status: 'disabled', mfaEnabled: true, lastLoginAt: '2026-08-01T08:00:00Z', createdAt: '' },
    ] });
    if (path === '/platform/plans') return json(200, { items: platformPlans });
    if (path === '/platform/institutes' && route.request().method() === 'POST') return json(201, { ...platformInstitutes[1], id: 'n1', adminUsername: 'meena', adminInviteLink: '/accept-invite?token=3f9c2a7be1d04c5a8e6b9f0d2c4a7e1b3f9c2a7be1d04c5a8e6b9f0d2c4a7e1b' });
    if (path === '/platform/institutes') return json(200, { items: platformInstitutes, page: { number: 1, size: 25, total: platformInstitutes.length } });
    if (path.startsWith('/platform/institutes/')) return json(200, platformInstitutes[0]);
    if (path === '/institute/appearance') return json(200, { accent: '#1F3A5F', preset: 'classic' });
    if (path === '/me/preferences') return json(200, { themeMode: 'light' });
    if (path === '/parent-links') return json(200, { items: parentAccounts, page: { number: 1, size: 25, total: parentAccounts.length } });
    if (path === '/guardians') return json(200, { items: [{ id: 'g4', name: 'Meena Iyer', phone: '9811122233' }], page: { number: 1, size: 20, total: 1 } });
    if (path === '/permissions/catalog') return json(200, { items: catalog });
    if (path === '/roles') return json(200, { items: roles });
    if (path === '/roles/r3') return json(200, frontOffice);
    if (path === '/users' && route.request().method() === 'POST') return json(201, { ...users[1], id: 'u9', inviteLink: '/accept-invite?token=3f9c2a7be1d04c5a8e6b9f0d2c4a7e1b3f9c2a7be1d04c5a8e6b9f0d2c4a7e1b', email: 'ravi.nair@school.test', emailQueued: true });
    if (path === '/colleagues') return json(200, { items: [{ id: 'u1', displayName: 'Asha Verma', label: 'Principal' }, { id: 'u2', displayName: 'Ravi Nair', label: 'Teacher' }, { id: 'u5', displayName: 'Kavita Rao', label: 'Teacher, Head of Department' }, { id: 'u6', displayName: 'Priya Sharma', label: 'Registrar' }], page: { number: 1, size: 25, total: 4 } });
    if (path === '/users') return json(200, { items: users, page: { number: 1, size: 25, total: users.length } });
    if (path.endsWith('/photo') && path.startsWith('/students/')) return json(200, { url: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#c9b79c"/><circle cx="32" cy="26" r="12" fill="#8a7458"/><rect x="12" y="42" width="40" height="22" rx="11" fill="#8a7458"/></svg>'), expiresAt: '' });
    if (path === '/academic-years' && promoMode !== 'off') return json(200, { items: [{ id: 'y1', name: '2026-27' }, { id: 'y2', name: '2027-28' }], page: { number: 1, size: 200, total: 2 } });
    if (path === '/classes' && promoMode !== 'off') return json(200, { items: [{ id: 'c5', name: 'Class 5' }, { id: 'c6', name: 'Class 6' }, { id: 'c7', name: 'Class 7' }], page: { number: 1, size: 200, total: 3 } });
    if (path === '/class-section-mappings' && promoMode !== 'off') return json(200, { items: new URL(route.request().url()).searchParams.get('yearId') === 'y1' ? [{ classId: 'c5', yearId: 'y1', sectionId: 'sa', sectionName: 'Section A' }] : [{ classId: 'c6', yearId: 'y2', sectionId: 'sa', sectionName: 'Section A' }, { classId: 'c6', yearId: 'y2', sectionId: 'sb', sectionName: 'Section B' }, { classId: 'c5', yearId: 'y2', sectionId: 'sa', sectionName: 'Section A' }], page: { number: 1, size: 200, total: 3 } });
    if (path === '/promotions/proposal') return json(200, { fromYearId: 'y1', fromYearName: '2026-27', toYearId: 'y2', toYearName: '2027-28', classId: 'c5', className: 'Class 5', sectionId: 'sa', sectionName: 'Section A', nextClassId: 'c6', nextClassName: 'Class 6', isLastClass: false, existingBatchId: promoMode === 'committed' ? 'b1' : null, existingBatchStatus: promoMode === 'committed' ? 'committed' : null, candidates: promoCandidates });
    if (path === '/promotions' && route.request().method() === 'POST') return json(201, { batch: promoBatch({}), rows: promoRows(false) });
    if (path === '/promotions') return json(200, { items: [promoBatch({}), promoBatch({ id: 'b2', fromClassName: 'Class 7', status: 'committed', committedAt: '2026-11-18T05:00:00Z', undoUntil: '2026-11-25T05:00:00Z', canUndo: true }), promoBatch({ id: 'b3', fromClassName: 'Class 8', fromSectionName: 'Section B', status: 'undone', undoneAt: '2026-11-19T05:00:00Z', undoReason: 'Wrong year' })], page: { number: 1, size: 25, total: 3 } });
    if (path === '/promotions/b1/preview') return json(200, promoOutcome(promoMode === 'problem'));
    if (path === '/promotions/b1/undo') return json(409, { code: 'cannot_undo', detail: 'This promotion can no longer be undone. Nothing was changed.', errors: [{ field: 's2', code: 'enrolment_changed', message: 'edited' }, { field: 's4', code: 'promoted_onward', message: 'again' }] });
    if (path === '/promotions/b1') return json(200, promoMode === 'committed' ? { batch: promoBatch({ status: 'committed', committedAt: '2026-11-21T05:00:00Z', committedByName: 'Asha Verma', undoUntil: '2026-11-28T05:00:00Z', canUndo: true }), rows: promoRows(true) } : { batch: promoBatch({}), rows: promoRows(false) });
    if (path === '/fee-categories') return json(200, { items: [{"id":"feeCategories1","code":"TUI","name":"Tuition","description":null,"status":"active"},{"id":"feeCategories2","code":"TRN","name":"Transport","description":"Bus and van fees","status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/fee-types') return json(200, { items: [{"id":"feeTypes1","code":"TF","name":"Tuition fee","categoryId":"c1","categoryName":"Tuition","frequency":"monthly","applicability":"all","isRefundable":false,"description":null,"status":"active"},{"id":"feeTypes2","code":"ADM","name":"Admission fee","categoryId":"c1","categoryName":"Tuition","frequency":"once","applicability":"new_students","isRefundable":false,"description":null,"status":"active"},{"id":"ft2","code":"BUS","name":"Bus fee","categoryId":"c2","categoryName":"Transport","frequency":"monthly","applicability":"optional","isRefundable":false,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 3 } });
    if (path === '/fee-collection/roster') return json(200, { items: [{ studentId: 's1', name: 'Asha Rao', registrationCode: 'R-0001', rollNumber: '1', totalDue: 0, paid: 725000 }, { studentId: 's2', name: 'Kabir Mehta', registrationCode: 'R-0002', rollNumber: '2', totalDue: 228000, paid: 0 }] });
    if (path === '/fee-collection/dues') return json(200, { studentId: 's2', studentName: 'Kabir Mehta', registrationCode: 'R-0002', className: 'Nursery', sectionName: 'A', scheduleId: 'fs1', scheduleName: 'Term 1', dueDate: '2026-04-10', paidOn: '2026-04-25', currency: 'INR', totalDue: 228000,
      lines: [{ feeTypeId: 'ft1', code: 'TF', name: 'Tuition fee', categoryName: 'Tuition', gross: 250000, concession: 25000, net: 225000, paid: 0, due: 225000 }], lateFees: [{ ruleId: 'lr1', code: 'LATE-10', amount: 3000, paid: 0, due: 3000 }] });
    if (path === '/payments') return json(200, { items: [
      { id: 'p3', number: 'RCT-2026-000003', studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-0001', scheduleName: 'Term 1', yearName: '2026-27', method: 'upi', paidOn: '2026-04-05', reference: 'UPI-448812', collectedBy: 'Meera Nair', amount: 20000, status: 'cancelled', refunded: 0 },
      { id: 'p2', number: 'RCT-2026-000002', studentId: 's2', studentName: 'Kabir Mehta', registrationCode: 'R-0002', scheduleName: 'Term 1', yearName: '2026-27', method: 'cheque', paidOn: '2026-04-04', reference: 'CHQ-004512', collectedBy: 'Meera Nair', amount: 228000, status: 'paid', refunded: 0 },
      { id: 'p1', number: 'RCT-2026-000001', studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-0001', scheduleName: 'Term 1', yearName: '2026-27', method: 'cash', paidOn: '2026-04-03', reference: null, collectedBy: null, amount: 705000, status: 'paid', refunded: 40000 }], page: { number: 1, size: 25, total: 3 }, totalAmount: 953000, currency: 'INR' });
    if (path === '/payments/p2/refund-options') return json(200, { receiptId: 'p2', number: 'RCT-2026-000002', amount: 228000, refunded: 0, cancelled: false, cancellable: true, lines: [{ feeTypeId: 'ft9', name: 'Caution deposit', isRefundable: true, paid: 100000, refunded: 0, refundable: 100000 }, { feeTypeId: 'ft1', name: 'Tuition fee', isRefundable: false, paid: 128000, refunded: 0, refundable: 0 }] });
    if (transportMode === 'error' && path === '/transport-fees') return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (transportMode === 'empty' && path === '/transport-fees') return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
    if (path === '/transport-fees' && route.request().method() === 'POST' && transportMode === 'inactive') return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'stopId', code: 'inactive', message: 'This stop is inactive. Choose an active stop.' }] });
    if (path === '/transport-fees' && route.request().method() === 'POST') return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'routeId', code: 'required', message: 'Choose the route.' }] });
    if (path === '/transport-fees') return json(200, { items: [
      { id: 'tf1', code: 'BUS-ZONE-A', chargeType: 'fixed', transportType: 'bus', amount: 150000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'all', effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' },
      { id: 'tf3', code: 'EAST-LOOP', chargeType: 'fixed', transportType: 'bus', amount: 120000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'route', appliesToRef: 'East Delhi loop', routeId: transportMode === 'no-trn' ? null : 'transportRoutes1', routeCode: transportMode === 'no-trn' ? null : 'R-01', routeName: transportMode === 'no-trn' ? null : 'East Delhi loop', studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' },
      // founder answer A-42 (c): rates already linked to a route or stop made inactive later
      ...(transportMode === 'no-trn' ? [] : [
        { id: 'tf6', code: 'NORTH-OLD', chargeType: 'fixed', transportType: 'bus', amount: 110000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'route', appliesToRef: 'North loop', routeId: 'transportRoutes9', routeCode: 'R-09', routeName: 'North loop', stopId: null, studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' },
        { id: 'tf7', code: 'MANDI-GATE', chargeType: 'fixed', transportType: 'van', amount: 70000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'stop', appliesToRef: 'Old Mandi Gate', routeId: null, stopId: 'transportStops9', stopCode: 'ST-09', stopName: 'Old Mandi Gate', studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' }]),
      { id: 'tf5', code: 'RING-ROAD', chargeType: 'fixed', transportType: 'van', amount: 90000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'route', appliesToRef: 'Old ring road loop', routeId: null, routeCode: null, routeName: null, stopId: null, studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' },
      { id: 'tf4', code: 'STAFF-WARDS', chargeType: 'fixed', transportType: 'van', amount: 60000, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'chosen_students', appliesToRef: null, studentCodes: 'R-0001, R-0002', effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' },
      { id: 'tf2', code: 'VAN-KM', chargeType: 'per_km', transportType: 'van', amount: 1250, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'transport_users', effectiveFrom: '2026-04-01', effectiveUntil: '2027-03-31', remarks: 'Beyond 5 km', status: 'active' }], page: { number: 1, size: 25, total: 2 } });
    if (path === '/registration-payments') return json(200, { items: [
      { id: 'rp1', number: 'REG-2026-000002', registrationId: 'r1', applicationNumber: 'REG-000014', applicantName: 'Meera Iyer', className: 'Nursery', yearName: '2026-27', amount: 50000, currency: 'INR', method: 'upi', paidOn: '2026-03-02', reference: 'UPI-55', note: null, collectedBy: 'Meera Nair', status: 'paid', cancelledAt: null, cancelReason: null },
      { id: 'rp0', number: 'REG-2026-000001', registrationId: 'r1', applicationNumber: 'REG-000014', applicantName: 'Meera Iyer', className: 'Nursery', yearName: '2026-27', amount: 5000, currency: 'INR', method: 'cash', paidOn: '2026-03-02', reference: null, note: null, collectedBy: 'Meera Nair', status: 'cancelled', cancelledAt: '2026-03-02T10:00:00Z', cancelReason: 'Wrong amount' }], page: { number: 1, size: 25, total: 2 }, totalAmount: 50000, currency: 'INR' });
    if (path === '/payment-declarations') return json(200, { items: [
      { id: 'd1', ackNo: 'ACK-000003', studentName: 'Kabir Mehta', registrationCode: 'R-0002', scheduleName: 'Term 1', amount: 228000, currency: 'INR', paidOn: '2026-04-05', method: 'bank_transfer', reference: 'UTR 4471 2290', note: 'Paid from my SBI account', status: 'awaiting_review', declaredBy: 'Sunil Mehta', decidedBy: null, decidedAt: null, decisionNote: null, receiptId: null, receiptNumber: null, createdAt: '2026-04-05T10:00:00Z' }], page: { number: 1, size: 25, total: 1 } });
    if (path === '/payment-gateway-status') return json(200, { items: [
      { id: 'g1', ref: 'GW-9F2C41A07B3E55D1', provider: 'sandbox', studentName: 'Asha Rao', registrationCode: 'R-0001', scheduleName: 'Term 1', amount: 450000, currency: 'INR', status: 'pending', checkoutUrl: null, failureReason: null, reviewNote: null, paidAt: null, checkedAt: null, receiptId: null, receiptNumber: null, initiatedBy: 'Sunil Rao', createdAt: '2026-04-06T09:12:00Z' },
      { id: 'g2', ref: 'GW-17AB00C3D4E5F601', provider: 'sandbox', studentName: 'Kabir Mehta', registrationCode: 'R-0002', scheduleName: 'Term 1', amount: 228000, currency: 'INR', status: 'paid', checkoutUrl: null, failureReason: null, reviewNote: 'Paid online but no receipt could be posted.', paidAt: '2026-04-06T09:20:00Z', checkedAt: '2026-04-06T09:21:00Z', receiptId: null, receiptNumber: null, initiatedBy: 'Sunil Mehta', createdAt: '2026-04-06T09:15:00Z' }], page: { number: 1, size: 25, total: 2 } });
    if (path === '/fee-collection-register') return json(200, { items: [
      { studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-0001', className: 'Nursery', sectionName: 'A', rollNumber: '1', billed: 750000, concession: 0, net: 750000, paid: 300000, lateFee: 5000, due: 455000, status: 'partial' },
      { studentId: 's2', studentName: 'Kabir Mehta', registrationCode: 'R-0002', className: 'Nursery', sectionName: 'A', rollNumber: '2', billed: 330000, concession: 25000, net: 305000, paid: 305000, lateFee: 0, due: 0, status: 'paid' },
      { studentId: 's3', studentName: 'Meera Iyer', registrationCode: 'R-0003', className: 'Nursery', sectionName: 'B', rollNumber: '3', billed: 250000, concession: 0, net: 250000, paid: 0, lateFee: 5000, due: 255000, status: 'unpaid' }],
      page: { number: 1, size: 50, total: 3 }, totals: { students: 3, billed: 1330000, concession: 25000, net: 1305000, paid: 605000, lateFee: 10000, due: 710000 }, scheduleName: 'Term 1', dueDate: '2026-04-10', yearName: '2026-27', currency: 'INR' });
    if (path === '/fee-insights/dashboard') return json(200, { yearId: 'y1', yearName: '2026-27', figures: { billed: 1330000, concession: 25000, net: 1305000, collected: 605000, lateFeeDue: 10000, outstanding: 710000 }, penalty: 5000, refunded: 20000, efficiencyBp: 4636, currency: 'INR',
      byClass: [{ id: 'c1', name: 'Nursery', dueDate: null, figures: { billed: 1330000, concession: 25000, net: 1305000, collected: 605000, lateFeeDue: 10000, outstanding: 710000 } }, { id: 'c2', name: 'Class 1', dueDate: null, figures: { billed: 900000, concession: 0, net: 900000, collected: 810000, lateFeeDue: 0, outstanding: 90000 } }],
      bySchedule: [{ id: 'fs1', name: 'Term 1', dueDate: '2026-04-10', figures: { billed: 1330000, concession: 25000, net: 1305000, collected: 605000, lateFeeDue: 10000, outstanding: 710000 } }] });
    if (path === '/fee-insights/trend') return json(200, { yearId: 'y1', yearName: '2026-27', currency: 'INR', months: [{ month: '2026-04', collected: 610000, refunded: 20000 }, { month: '2026-05', collected: 180000, refunded: 0 }] });
    if (path === '/payment-refunds') return json(200, { items: [
      { id: 'f2', number: 'RFD-2026-000002', receiptId: 'p3', receiptNumber: 'RCT-2026-000003', studentName: 'Asha Rao', registrationCode: 'R-0001', yearName: '2026-27', kind: 'cancellation', status: 'requested', decidedBy: null, amount: 20000, refundedOn: '2026-04-06', method: 'upi', reference: null, reason: 'Entered twice', refundedBy: 'Meera Nair', lines: [] },
      { id: 'f1', number: 'RFD-2026-000001', receiptId: 'p1', receiptNumber: 'RCT-2026-000001', studentName: 'Asha Rao', registrationCode: 'R-0001', yearName: '2026-27', kind: 'refund', status: 'approved', decidedBy: 'Ravi Verma', amount: 40000, refundedOn: '2026-04-05', method: 'bank_transfer', reference: 'NEFT-88123', reason: 'Left school', refundedBy: 'Meera Nair', lines: [] }], page: { number: 1, size: 25, total: 2 }, totalAmount: 60000, currency: 'INR' });
    if (path === '/payments/p2') return json(200, { id: 'p2', number: 'RCT-2026-000002', studentName: 'Kabir Mehta', registrationCode: 'R-0002', className: 'Nursery', sectionName: 'A', scheduleName: 'Term 1', yearName: '2026-27', method: 'cheque', paidOn: '2026-04-04', reference: 'CHQ-004512', note: null, collectedBy: 'Meera Nair', amount: 228000, lines: [{ kind: 'late_fee', label: 'Late fee (LATE-10)', amount: 3000 }, { kind: 'fee', label: 'Tuition fee', amount: 225000 }] });
    if (path === '/fee-settings') return json(200, { electionScope: 'year', locked: false });
    if (path === '/student-fee-elections') return json(200, { items: [{ id: 'e1', studentId: 's1', registrationCode: 'R-0001', studentName: 'Asha Rao', feeTypeId: 'ft2', feeTypeCode: 'BUS', feeTypeName: 'Bus fee', yearId: 'y1', yearName: '2026-27', electedOn: '2026-04-02', note: null, status: 'active' }, { id: 'e2', studentId: 's2', registrationCode: 'R-0002', studentName: 'Kabir Mehta', feeTypeId: 'ft2', feeTypeCode: 'BUS', feeTypeName: 'Bus fee', yearId: 'y1', yearName: '2026-27', electedOn: '2026-04-02', note: 'Stops after Term 1', status: 'inactive' }], page: { number: 1, size: 25, total: 2 } });
    if (path === '/student-concessions') return json(200, { items: [{ id: 'sc1', studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-0001', concessionTypeId: 'ct1', concessionTypeCode: 'STF', concessionTypeName: 'Staff ward', valueType: 'percentage', value: 1000, effectiveFrom: '2026-04-01', effectiveUntil: null, note: null, feeTypes: [{ id: 'ft1', code: 'TF', name: 'Tuition fee' }], status: 'active' }], page: { number: 1, size: 25, total: 1 } });
    if (path === '/fee-structures') return json(200, { yearId: 'y1', yearName: '2026-27', classId: 'c1', className: 'Nursery', currency: 'INR', total: 370000, rows: [
      { feeTypeId: 'ft1', feeTypeCode: 'TF', feeTypeName: 'Tuition fee', categoryName: 'Tuition', frequency: 'monthly', status: 'active', amount: 250000 },
      { feeTypeId: 'ft2', feeTypeCode: 'BUS', feeTypeName: 'Bus fee', categoryName: 'Transport', frequency: 'monthly', status: 'active', amount: 120000 },
      { feeTypeId: 'ft3', feeTypeCode: 'ADM', feeTypeName: 'Admission fee', categoryName: 'Tuition', frequency: 'once', status: 'active', amount: null }] });
    if (path === '/fee-schedules') return json(200, { items: [{ id: 'fs1', yearId: 'y1', yearName: '2026-27', name: 'Term 1', startDate: '2026-04-01', endDate: '2026-06-30', dueDate: '2026-04-10', feeTypes: [{ id: 'ft1', code: 'TF', name: 'Tuition fee' }, { id: 'ft2', code: 'BUS', name: 'Bus fee' }], status: 'active' }], page: { number: 1, size: 25, total: 1 } });
    if (path === '/late-fee-rules') return json(200, { items: [{ id: 'lr1', code: 'LATE-10', daysAfterDue: 10, valueType: 'fixed', value: 10000, maxCap: null, currency: 'INR', description: null, feeTypes: [{ id: 'ft1', code: 'TF', name: 'Tuition fee' }], status: 'active' }], page: { number: 1, size: 25, total: 1 } });
    if (path === '/concession-types') return json(200, { items: [{"id":"concessionTypes1","code":"SIB","name":"Sibling","valueType":"fixed","defaultValue":50000,"currency":"INR","rteOnly":false,"description":null,"status":"active"},{"id":"concessionTypes2","code":"STF","name":"Staff ward","valueType":"percentage","defaultValue":2500,"currency":"INR","rteOnly":false,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/student-absences') return json(200, { items: [{"id":"studentAbsences1","code":"ABS-000001","registrationCode":"R-1","studentName":"Asha Verma","className":"Class 5","reason":"Fever","firstDayAway":"2026-07-01","lastDayAway":"2026-07-03","stage":"reported","reportedBy":"Mother","studentId":"s1","excuseRequested":true,"note":null},{"id":"studentAbsences2","code":"ABS-000002","registrationCode":"R-2","studentName":"Ravi Kumar","className":"Class 6","reason":"Family function","firstDayAway":"2026-07-08","lastDayAway":"2026-07-08","stage":"excused","reportedBy":null,"studentId":"s2","excuseRequested":false,"note":null}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/attendance-registers') return json(200, { items: [{"id":"attendanceRegisters1","code":"ATR-000001","className":"Class 5","sectionName":"A","attendanceDate":"2026-07-01","yearName":"2026-27","yearId":"y1","classId":"c1","sectionId":"s1"},{"id":"attendanceRegisters2","code":"ATR-000002","className":"Class 5","sectionName":"B","attendanceDate":"2026-07-01","yearName":"2026-27","yearId":"y1","classId":"c1","sectionId":"s2"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/certificate-templates/placeholders') return json(200, { items: certPlaceholders });
    if (path === '/print-templates/tokens/fee_receipt') return json(200, { documentKind: 'fee_receipt', items: receiptTokens });
    if (path === '/certificate-templates' && route.request().method() === 'POST') return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'body', code: 'unknown_placeholder', message: 'Unknown placeholder: {{student.nme}}. Choose one from the list.' }] });
    if (path === '/print-templates' && route.request().method() === 'POST') return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'isDefault', code: 'another_default', message: 'Another template is already the default for this document. Unset it first.' }] });
    if (path === '/certificate-templates') return crtMode === 'error' ? json(500, { code: 'internal', detail: 'The certificate templates could not be loaded. Try again in a moment.' }) : json(200, crtPage(certTemplates));
    if (path === '/print-templates') return json(200, crtPage(printTemplates));
    if (path === '/report-card-templates/signature-options') return json(200, { items: rcSigners });
    if (path === '/report-card-templates') return json(200, crtPage(rcTemplates));
    if (path === '/academic-terms') return json(200, { items: rcTerms, page: { number: 1, size: 200, total: rcTerms.length } });
    if (path === '/attendance-statuses') return json(200, { items: [{"id":"attendanceStatuses1","code":"P","name":"Present","shortName":"P","category":"present","color":"#2E7D32","isDefault":true,"displayOrder":1,"description":null,"status":"active"},{"id":"attendanceStatuses2","code":"A","name":"Absent","shortName":"A","category":"absent","color":"#C62828","isDefault":false,"displayOrder":2,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/entity-configs') return json(200, { items: [{"id":"entityConfigs1","configType":"house","code":"RED","name":"Red House","description":null,"sortOrder":1,"status":"active"},{"id":"entityConfigs2","configType":"leave_reason","code":"SICK","name":"Sick leave","description":"Illness with a note","sortOrder":2,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/gallery-settings') return json(200, { photosEnabled: comMode !== 'off' });
    if (comMode === 'off' && (path === '/gallery' || path.startsWith('/gallery/'))) return json(403, { code: 'gallery_disabled', detail: 'Photos are turned off.' });
    if (path === '/gallery' && comMode === 'error') return json(500, { code: 'internal', detail: 'The albums could not be loaded. Please try again.' });
    if (path === '/gallery') return json(200, { items: comMode === 'empty' ? [] : comAlbums.map(comGalleryAlbum), page: { number: 1, size: 24, total: comMode === 'empty' ? 0 : comAlbums.length } });
    if (path === '/gallery/al1') return comMode === 'error' ? json(500, { code: 'internal', detail: 'The album could not be loaded. Please try again.' }) : json(200, { ...comGalleryAlbum(comAlbums[0]), photos: comMode === 'empty' ? [] : comGalleryPhotos });
    if (path.startsWith('/gallery/al1/photos/') && path.endsWith('/link')) return json(200, { url: comPhotoSvg(Number(path.split('/')[4].slice(2))), contentType: 'image/svg+xml', expiresAt: new Date(Date.now() + 3e5).toISOString() });
    if (path.startsWith('/albums') && comMode === 'error') return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (path === '/albums') return comMode === 'empty' ? json(200, comEmptyPage) : json(200, { items: comAlbums, page: { number: 1, size: 25, total: comAlbums.length } });
    if (path.startsWith('/instant-messages') && comMode === 'error') return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (path === '/instant-messages/channels') return json(200, { items: comChannels });
    if (path === '/instant-messages') return comMode === 'empty' ? json(200, comEmptyPage) : json(200, { items: comMessages, page: { number: 1, size: 25, total: comMessages.length } });
    if (path.startsWith('/circulars') && comMode === 'error') return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (path === '/me/circulars/cc2') return comMode === 'error' ? json(500, { code: 'internal' }) : json(200, { id: 'cc2', title: 'Fee reminder for term 2', body: 'The second term fee is due on 15 January.\n\nPlease pay at the school office or online to avoid a late fee.', summary: 'Term 2 fee due 15 Jan', importance: 'urgent', sentAt: '2026-12-02T04:30:00Z', readAt: null });
    if (path === '/me/instant-messages/im2') return comMode === 'error' ? json(500, { code: 'internal' }) : json(200, { id: 'im2', title: 'Sports kit', body: 'Please send the sports kit on Friday.', sentAt: '2026-12-02T04:30:00Z', readAt: null });
    if (path.startsWith('/me/instant-messages/')) return json(404, { code: 'not_found' });
    if (path.startsWith('/me/circulars/')) return json(404, { code: 'not_found' });
    if (path === '/circulars/channels') return json(200, { items: comChannels });
    if (path === '/circulars') return comMode === 'empty' ? json(200, comEmptyPage) : json(200, { items: comCirculars, page: { number: 1, size: 25, total: comCirculars.length } });
    if (dutyMode === 'error' && path.startsWith('/duty-')) return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (dutyMode === 'empty' && path.startsWith('/duty-')) return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
    if (path === '/duty-types') return json(200, { items: [{"id":"dutyTypes1","code":"GATE","name":"Morning gate duty","staffType":"any","startTime":"07:30","endTime":"08:10","staffNeeded":2,"needsFreePeriod":false,"displayOrder":1,"description":"Greet students at the main gate.","status":"active"},{"id":"dutyTypes2","code":"LUNCH","name":"Lunch hall duty","staffType":"teaching","startTime":"12:30","endTime":"13:10","staffNeeded":3,"needsFreePeriod":true,"displayOrder":2,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/duty-rosters') return json(200, { items: [{"id":"dutyRosters1","code":"GATE-MON","title":"Monday gate rota","dutyTypeId":"dutyTypes1","dutyTypeName":"Morning gate duty","repeats":"weekly","weekday":"monday","dayOfMonth":null,"fromDate":"2026-07-01","untilDate":"2027-03-31","startTime":"07:30","endTime":"08:10","includeClosedDays":false,"notes":null,"status":"active","staff":[{"userId":"u2","name":"Ravi Nair","position":1},{"userId":"u5","name":"Kavita Rao","position":2},{"userId":"u6","name":"Priya Sharma","position":3}]},{"id":"dutyRosters2","code":"LUNCH-D","title":"Daily lunch hall","dutyTypeId":"dutyTypes2","dutyTypeName":"Lunch hall duty","repeats":"daily","weekday":null,"dayOfMonth":null,"fromDate":"2026-07-01","untilDate":null,"startTime":null,"endTime":null,"includeClosedDays":false,"notes":null,"status":"active","staff":[{"userId":"u5","name":"Kavita Rao","position":1},{"userId":"u2","name":"Ravi Nair","position":2}]},{"id":"dutyRosters3","code":"FIRE-M","title":"Fire drill check","dutyTypeId":"dutyTypes1","dutyTypeName":"Morning gate duty","repeats":"monthly","weekday":null,"dayOfMonth":15,"fromDate":"2026-07-01","untilDate":null,"startTime":null,"endTime":null,"includeClosedDays":false,"notes":null,"status":"inactive","staff":[]}], page: { number: 1, size: 25, total: 3 } });
    if (path === '/duty-assignments') return json(200, { items: [{"id":"dutyAssignments1","dutyDate":"2026-12-01","dutyTypeId":"dutyTypes1","dutyTypeName":"Morning gate duty","staffUserId":"u2","staffName":"Ravi Nair","startTime":"07:30","endTime":"08:10","remarks":null,"status":"scheduled","rosterId":"dutyRosters1","editedByHand":false},{"id":"dutyAssignments2","dutyDate":"2026-11-30","dutyTypeId":"dutyTypes2","dutyTypeName":"Lunch hall duty","staffUserId":"u5","staffName":"Kavita Rao","startTime":null,"endTime":null,"remarks":"Covered for Priya","status":"done","rosterId":null,"editedByHand":false}], page: { number: 1, size: 25, total: 2 } });
    if (transportMode === 'error' && path.startsWith('/transport-')) return json(500, { code: 'internal', detail: 'The list could not be loaded. Please try again.' });
    if (transportMode === 'empty' && path.startsWith('/transport-')) return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
    if (path.startsWith('/transport-stops/') && route.request().method() === 'DELETE') return json(409, { code: 'in_use', detail: 'A transport fee rate applies to this stop. Change or remove the rate first.' });
    if (path.startsWith('/transport-routes/') && route.request().method() === 'DELETE') return json(409, { code: 'in_use', detail: 'Stops or vehicles are still on this route. Remove them first.' });
    if (path === '/transport-route-vehicle-mappings/rv1' && route.request().method() === 'PUT')
      return json(400, { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'vehicleId', code: 'overlap', message: 'This vehicle already runs route R-02 from 2026-04-01 with no end date. A vehicle serves one route at a time: end that assignment first or choose other dates.' }] });
    if (path === '/transport-route-stop-mappings') return json(200, { items: [
      { id: 'rs1', routeId: 'transportRoutes1', routeCode: 'R-01', routeName: 'East Delhi loop', stopId: 'transportStops1', stopCode: 'ST-01', stopName: 'Laxmi Nagar Chowk', stopNumber: 1, stopType: 'both', pickupArrival: '07:10', pickupDeparture: '07:12', dropArrival: '14:40', dropDeparture: '14:41', distanceFromPreviousMeters: 0, remarks: null, status: 'active' },
      { id: 'rs2', routeId: 'transportRoutes1', routeCode: 'R-01', routeName: 'East Delhi loop', stopId: 'transportStops2', stopCode: 'ST-02', stopName: 'Preet Vihar Market', stopNumber: 2, stopType: 'pickup', pickupArrival: '07:20', pickupDeparture: null, dropArrival: null, dropDeparture: null, distanceFromPreviousMeters: 2350, remarks: 'Near the petrol pump', status: 'active' },
      { id: 'rs3', routeId: 'transportRoutes1', routeCode: 'R-01', routeName: 'East Delhi loop', stopId: 'transportStops3', stopCode: 'ST-03', stopName: 'Nirman Vihar', stopNumber: 3, stopType: 'drop', pickupArrival: null, pickupDeparture: null, dropArrival: '14:25', dropDeparture: '14:26', distanceFromPreviousMeters: 850, remarks: null, status: 'inactive' }], page: { number: 1, size: 25, total: 3 } });
    if (path === '/transport-route-vehicle-mappings') return json(200, { items: [
      { id: 'rv1', routeId: 'transportRoutes1', routeCode: 'R-01', routeName: 'East Delhi loop', vehicleId: 'transportVehicles1', vehicleCode: 'BUS-07', registrationNumber: 'DL 1P C 4521', seats: 40, vehicleStatus: 'active', effectiveFrom: '2026-04-01', effectiveTo: '2027-03-31', morningTripStart: '06:45', eveningTripStart: '14:10', status: 'active', remarks: null, otherVehiclesOnRoute: 1 },
      { id: 'rv2', routeId: 'transportRoutes1', routeCode: 'R-01', routeName: 'East Delhi loop', vehicleId: 'transportVehicles2', vehicleCode: 'VAN-02', registrationNumber: 'DL 3C AB 1234', seats: 12, vehicleStatus: 'under_maintenance', effectiveFrom: '2026-07-01', effectiveTo: null, morningTripStart: '07:00', eveningTripStart: null, status: 'active', remarks: 'Extra van for the new colony', otherVehiclesOnRoute: 1 },
      { id: 'rv3', routeId: 'transportRoutes2', routeCode: 'R-02', routeName: 'Mayur Vihar express', vehicleId: 'transportVehicles3', vehicleCode: 'BUS-09', registrationNumber: 'DL 1P D 7781', seats: 32, vehicleStatus: 'active', effectiveFrom: '2026-04-01', effectiveTo: null, morningTripStart: '06:50', eveningTripStart: '14:15', status: 'active', remarks: null, otherVehiclesOnRoute: 0 }], page: { number: 1, size: 25, total: 3 } });
    if (path === '/transport-stops/transportStops9') return json(200, { id: 'transportStops9', code: 'ST-09', name: 'Old Mandi Gate', zone: 'East', landmark: null, latitude: null, longitude: null, description: null, status: 'inactive' });
    if (path === '/transport-stops') return json(200, { items: [{"id":"transportStops1","code":"ST-01","name":"Laxmi Nagar Chowk","zone":"East","landmark":"Opposite the metro station","latitude":28.630567,"longitude":77.277376,"description":null,"status":"active"},{"id":"transportStops2","code":"ST-02","name":"Preet Vihar Market","zone":"East","landmark":null,"latitude":null,"longitude":null,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/transport-routes') return json(200, { items: [{"id":"transportRoutes1","code":"R-01","name":"East Delhi loop","runs":"both","origin":"Laxmi Nagar Chowk","destination":"School main gate","distanceMeters":12500,"estimatedMinutes":45,"shift":"Morning shift","description":null,"status":"active"},{"id":"transportRoutes2","code":"R-02","name":"Mayur Vihar express","runs":"pickup","origin":"Mayur Vihar Phase 1","destination":"School main gate","distanceMeters":8000,"estimatedMinutes":30,"shift":null,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/transport-vehicles') return json(200, { items: [{"id":"transportVehicles1","code":"BUS-07","registrationNumber":"DL 1P C 4521","vehicleType":"bus","make":"Tata","model":"Starbus","color":"Yellow","seatingCapacity":40,"fuelType":"cng","isOwned":true,"fitnessExpiresOn":"2027-03-31","permitExpiresOn":"2027-01-15","insuranceExpiresOn":"2026-12-31","pucExpiresOn":"2027-02-28","documentStatus":"valid","description":null,"status":"active"},{"id":"transportVehicles2","code":"VAN-02","registrationNumber":"DL 3C AB 1234","vehicleType":"van","make":"Force","model":"Traveller","color":null,"seatingCapacity":12,"fuelType":"diesel","isOwned":false,"fitnessExpiresOn":null,"permitExpiresOn":null,"insuranceExpiresOn":"2026-12-10","pucExpiresOn":null,"documentStatus":"expiring_soon","description":null,"status":"under_maintenance"},{"id":"transportVehicles3","code":"BUS-09","registrationNumber":"DL 1P D 7781","vehicleType":"bus","make":"Ashok Leyland","model":"Lynx","color":"Yellow","seatingCapacity":32,"fuelType":"diesel","isOwned":true,"fitnessExpiresOn":"2026-11-20","permitExpiresOn":null,"insuranceExpiresOn":null,"pucExpiresOn":null,"documentStatus":"expired","description":null,"status":"active"},{"id":"transportVehicles4","code":"CAR-01","registrationNumber":"DL 8C AA 0042","vehicleType":"car","make":null,"model":null,"color":null,"seatingCapacity":4,"fuelType":"petrol","isOwned":false,"fitnessExpiresOn":null,"permitExpiresOn":null,"insuranceExpiresOn":null,"pucExpiresOn":null,"documentStatus":null,"description":null,"status":"active"}], page: { number: 1, size: 25, total: 4 } });
    if (path === '/examination-types') return json(200, { items: [{ id: 'et1', code: 'UT', name: 'Unit test', weightage: 1000, gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null, description: null, status: 'active' }, { id: 'et2', code: 'HY', name: 'Half-yearly', weightage: 3000, gradeScaleId: 'gs1', gradeScaleCode: 'CBSE9', gradeScaleName: 'Nine-point scale', description: null, status: 'active' }, { id: 'et3', code: 'AN', name: 'Annual', weightage: 6000, gradeScaleId: 'gs1', gradeScaleCode: 'CBSE9', gradeScaleName: 'Nine-point scale', description: 'Board pattern', status: 'active' }], page: { number: 1, size: 25, total: 3 } });
    // A-30 (e): a grade scale in use cannot be deleted; the picker asks for active scales only
    if (path === '/grade-scales/gs1' && route.request().method() === 'DELETE') return json(409, { code: 'in_use', detail: 'Examination types or examinations use this grade scale. Choose another scale for them or make this one inactive.' });
    if (path === '/grade-scales') {
      const st = new URL(route.request().url()).searchParams.get('status');
      const all = [{ id: 'gs1', code: 'CBSE9', name: 'Nine-point scale', description: null, bandCount: 3, status: 'active' }, { id: 'gs2', code: 'PRI', name: 'Primary descriptive', description: null, bandCount: 0, status: 'inactive' }, { id: 'gs3', code: 'FIVE', name: 'Five-point scale', description: null, bandCount: 5, status: 'active' }];
      const items = st ? all.filter((g) => g.status === st) : all;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/grade-scale-bands') return json(200, { items: [{ id: 'b1', scaleId: 'gs1', scaleName: 'Nine-point scale', grade: 'A1', minPercent: 9100, maxPercent: 10000, gradePoint: 10, color: '#2E7D32', remarks: 'Outstanding' }, { id: 'b2', scaleId: 'gs1', scaleName: 'Nine-point scale', grade: 'A2', minPercent: 8100, maxPercent: 9050, gradePoint: 9, color: null, remarks: null }, { id: 'b3', scaleId: 'gs1', scaleName: 'Nine-point scale', grade: 'B1', minPercent: 7100, maxPercent: 8050, gradePoint: 8, color: null, remarks: null }], page: { number: 1, size: 25, total: 3 } });
    if (path === '/entrance-exams') return json(200, { items: [{ id: 'ee1', code: 'EEX-000001', yearId: 'y2', yearName: '2027-28', title: 'Class 6 admission test', examDate: '2027-02-14', examCentre: 'Main block, Hall 2', startTime: '10:00', endTime: '11:30', maxMarks: 100, passingMarks: 32.5, instructions: 'Bring a pencil and the admit card.', classCount: 2, createdAt: '', updatedAt: '' }, { id: 'ee2', code: 'EEX-000002', yearId: 'y2', yearName: '2027-28', title: 'Class 9 scholarship test', examDate: '2027-02-21', examCentre: null, startTime: '09:00', endTime: '10:00', maxMarks: 50, passingMarks: 20, instructions: null, classCount: 0, createdAt: '', updatedAt: '' }], page: { number: 1, size: 25, total: 2 } });
    if (path === '/entrance-exam-registrations') {
      const cand = (n, o) => ({ id: `eer${n}`, entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', examDate: '2027-02-14', rollNumber: n, studentRegistrationId: `r${n}`, applicationNumber: `REG-00004${n}`, applicantName: 'Diya Singh', classId: 'c6', className: 'Class 6', status: 'registered', withdrawnAt: null, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', ...o });
      const items = [cand(1, {}), cand(2, { applicantName: 'Kabir Iyer', status: 'withdrawn', withdrawnAt: '2026-12-03T09:00:00Z' }), cand(3, { applicantName: 'Aarav Sharma', className: 'Class 7', classId: 'c7' })];
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/entrance-exam-mappings') {
      const e = new URL(route.request().url()).searchParams.get('entranceExamId');
      const all = [{ id: 'em1', entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', yearId: 'y2', yearName: '2027-28', classId: 'c6', classCode: 'VI', className: 'Class 6', minAgeMonths: 126, maxAgeMonths: 137, ageOnDate: '2027-03-31', createdAt: '', updatedAt: '' }, { id: 'em2', entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', yearId: 'y2', yearName: '2027-28', classId: 'c7', classCode: 'VII', className: 'Class 7', minAgeMonths: null, maxAgeMonths: null, ageOnDate: null, createdAt: '', updatedAt: '' }];
      const items = e ? all.filter((m) => m.entranceExamId === e) : all;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/examinations') return json(200, { items: [{ id: 'ex1', title: 'Unit test 1: Mathematics', examinationTypeId: 'et1', examinationTypeCode: 'UT', examinationTypeName: 'Unit test', termId: 't1', termTitle: 'Term 1', yearId: 'y1', yearName: '2026-27', classId: 'c5', classCode: 'V', className: 'Class 5', sectionId: 'sa', sectionCode: 'A', sectionName: 'A', subjectId: 'sub1', subjectCode: 'MAT', subjectName: 'Mathematics', teacherId: 'u2', teacherName: 'Ravi Nair', examDate: '2026-12-04', startTime: '09:30', endTime: '10:30', maxMarks: 25, passingMarks: 9, gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null, effectiveGradeScaleId: null, effectiveGradeScaleCode: null, effectiveGradeScaleName: null, createdAt: '', updatedAt: '' }, { id: 'ex2', title: 'Half-yearly: English', examinationTypeId: 'et2', examinationTypeCode: 'HY', examinationTypeName: 'Half-yearly', termId: 't1', termTitle: 'Term 1', yearId: 'y1', yearName: '2026-27', classId: 'c5', classCode: 'V', className: 'Class 5', sectionId: 'sb', sectionCode: 'B', sectionName: 'B', subjectId: 'sub2', subjectCode: 'ENG', subjectName: 'English', teacherId: null, teacherName: null, examDate: '2026-12-15', startTime: null, endTime: null, maxMarks: 80, passingMarks: 26.5, gradeScaleId: null, gradeScaleCode: null, gradeScaleName: null, effectiveGradeScaleId: 'gs1', effectiveGradeScaleCode: 'CBSE9', effectiveGradeScaleName: 'Nine-point scale', createdAt: '', updatedAt: '' }, { id: 'ex3', title: 'Annual: Science', examinationTypeId: 'et3', examinationTypeCode: 'AN', examinationTypeName: 'Annual', termId: 't1', termTitle: 'Term 1', yearId: 'y1', yearName: '2026-27', classId: 'c5', classCode: 'V', className: 'Class 5', sectionId: 'sa', sectionCode: 'A', sectionName: 'A', subjectId: 'sub3', subjectCode: 'SCI', subjectName: 'Science', teacherId: 'u2', teacherName: 'Ravi Nair', examDate: '2027-03-02', startTime: '09:00', endTime: '12:00', maxMarks: 80, passingMarks: 26.5, gradeScaleId: 'gs3', gradeScaleCode: 'FIVE', gradeScaleName: 'Five-point scale', effectiveGradeScaleId: 'gs3', effectiveGradeScaleCode: 'FIVE', effectiveGradeScaleName: 'Five-point scale', createdAt: '', updatedAt: '' }], page: { number: 1, size: 25, total: 3 } });
    if (path === '/daily-diary-entries') return json(200, { items: [{"id":"dailyDiary1","classSectionId":"m1","className":"Class 5 A","date":"2026-11-25","subjectId":"sub1","subjectName":"Mathematics","period":2,"taught":"Fractions: adding unlike denominators","homework":"Exercise 4.2, questions 1 to 10","homeworkDue":"2026-11-26","familyNote":null,"teacherName":"Asha Verma"},{"id":"dailyDiary2","classSectionId":"m1","className":"Class 5 A","date":"2026-11-25","subjectId":null,"subjectName":null,"period":null,"taught":null,"homework":"Bring a leaf for the science project","homeworkDue":null,"familyNote":"Sports day practice on Friday.","teacherName":"Asha Verma"}], page: { number: 1, size: 25, total: 2 } });
    if (path === '/enquiry-discussions') {
      const e = new URL(route.request().url()).searchParams.get('enquiryId');
      const items = e ? discussions.filter((d) => d.enquiryId === e) : discussions;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/admission-insights') return insightsMode === 'error' ? json(500, { code: 'internal', detail: 'The figures could not be loaded. Please try again.' }) : json(200, insightsMode === 'empty' ? emptyInsights : insights);
    if (path === '/enquiries') return json(200, { items: enquiries, page: { number: 1, size: 25, total: enquiries.length } });
    if (path === '/student-conduct-records' && route.request().method() === 'GET') {
      if (conductMode === 'error') return json(500, { code: 'internal', detail: 'The conduct records could not be loaded. Please try again.' });
      const items = conductMode === 'empty' ? [] : conduct;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/student-conduct-records' && route.request().method() === 'POST') return json(201, conduct[0]);
    if (path.startsWith('/student-conduct-records/')) return route.request().method() === 'DELETE' ? route.fulfill({ status: 204 }) : json(200, conduct[0]);
    if (path === '/student-pauses' && route.request().method() === 'GET') {
      if (pausesMode === 'error') return json(500, { code: 'internal', detail: 'The pauses could not be loaded. Please try again.' });
      const items = pausesMode === 'empty' ? [] : pauses;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/student-pauses' && route.request().method() === 'POST') return pausesMode === 'conflict' ? json(409, { code: 'already_paused', detail: 'x' }) : json(201, pauses[0]);
    if (path.startsWith('/student-pauses/')) return json(200, pauses[0]);
    if (path === '/onboarding/go-live') {
      const domains = [{ id: 'academic', title: 'Academic structure', status: 'ready', percent: 100, assessable: true, ready: true }, { id: 'students', title: 'Students and guardians', status: 'in_progress', percent: 62, assessable: true, ready: false }, { id: 'fees', title: 'Fees', status: 'not_started', percent: 0, assessable: false, ready: false }];
      return json(200, { tenantStatus: 'onboarding', open: false, domains, reasons: ['Students and guardians is not ready (62 %).', 'Fees has no data source yet.'], history: [] });
    }
    if (path === '/onboarding/control-tower') {
      if (towerMode === 'error') return json(500, { code: 'internal', detail: 'The control tower could not be loaded. Please try again.' });
      if (towerMode === 'denied') return json(403, { code: 'permission_denied', detail: 'You do not have permission to see the control tower.' });
      const domains = towerMode === 'empty' ? [] : towerDomains;
      return json(200, { domains, total: domains.length, ready: domains.filter((d) => d.status === 'ready').length, percent: domains.length ? 12 : 0 });
    }
    if (path.startsWith('/onboarding/control-tower/domains/')) return json(200, towerDomains[1]);
    if (path === '/alumni') {
      if (alumniMode === 'error') return json(500, { code: 'internal', detail: 'The alumni could not be loaded. Please try again.' });
      const items = alumniMode === 'empty' ? [] : alumni;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/academic-years' && alumniMode !== 'off') return json(200, { items: [{ id: 'y1', name: '2025-26' }, { id: 'y2', name: '2026-27' }], page: { number: 1, size: 200, total: 2 } });
    if (path === '/student-identity') {
      if (identityMode === 'error') return json(500, { code: 'internal', detail: 'The search could not be completed. Please try again.' });
      return json(200, { items: identityMode === 'empty' ? [] : identityMatches });
    }
    if (path.startsWith('/student-identity/')) return identityMode === 'cardError' ? json(500, { code: 'internal', detail: 'The card could not be loaded. Please try again.' }) : json(200, identityCard(identityMode === 'hidden'));
    if (path === '/student-electives' && route.request().method() === 'GET') {
      if (electivesMode === 'error') return json(500, { code: 'internal', detail: 'The choices could not be loaded. Please try again.' });
      const items = electivesMode === 'empty' ? [] : elChoices;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/student-electives/roster') return json(200, elRoster);
    if (path === '/attendance-insights') return json(200, attInsights);
    if (path === '/capture-attendance') return json(200, capSheet);
    if (path === '/attendance-settings') return json(200, { cutoffTime: '23:59', lockAfterDays: 0, updatedAt: null });
    if (path.startsWith('/student-electives/')) return json(200, elChoices[0]);
    if (path === '/student-elective-changes' && route.request().method() === 'GET') {
      const items = electivesMode === 'empty' ? [] : elChanges;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/elective-groups') return json(200, { items: [{ id: 'g1', name: 'Stream subjects' }], page: { number: 1, size: 200, total: 1 } });
    if (path === '/student-transfers' && route.request().method() === 'GET') {
      if (transfersMode === 'error') return json(500, { code: 'internal', detail: 'The transfers could not be loaded. Please try again.' });
      const items = transfersMode === 'empty' ? [] : transfers;
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/student-transfers' && route.request().method() === 'POST') return transfersMode === 'conflict' ? json(409, { code: 'open_transfer', detail: 'x' }) : json(201, transfers[0]);
    if (path.endsWith('/certificate') && path.startsWith('/student-transfers/')) return transfersMode === 'notcompleted' ? json(409, { code: 'not_completed', detail: 'x' }) : json(200, certificate);
    if (path.endsWith('/complete') && path.startsWith('/student-transfers/')) return json(200, { transfer: transfers[2], alreadyCompleted: false });
    if (path.startsWith('/student-transfers/')) return json(200, transfers[0]);
    if (path === '/admissions') return json(200, { items: admissions, page: { number: 1, size: 25, total: admissions.length } });
    if (path.startsWith('/admissions/') && path.endsWith('/admit')) return json(201, { registrationId: 'r43', applicationNumber: 'REG-00043', alreadyAdmitted: false, student: { id: 's9', registrationCode: 'STU-000045', fullName: 'Diya Singh', className: 'Nursery', sectionName: 'A', rollNumber: '1' }, enrollmentId: 'e1', yearName: '2027-28', guardians: [], notes: [] });
    if (path === '/class-section-mappings') return json(200, { items: [{ id: 'm1', classId: 'c1', className: 'Class 5', yearId: 'y1', sectionId: 's1', sectionName: 'A' }, { id: 'm2', classId: 'c1', className: 'Class 5', yearId: 'y1', sectionId: 's2', sectionName: 'B' }, { id: 'm3', classId: 'c2', className: 'Class 6', yearId: 'y1', sectionId: 's1', sectionName: 'A' }], page: { number: 1, size: 200, total: 3 } });
    if (path === '/student-registrations') return json(200, { items: registrations, page: { number: 1, size: 25, total: registrations.length } });
    if (path === '/academic-years') return json(200, { items: [{ id: 'y1', name: '2026-27' }, { id: 'y2', name: '2027-28' }], page: { number: 1, size: 200, total: 2 } });
    if (path === '/classes') return json(200, { items: [{ id: 'c1', name: 'Nursery' }, { id: 'c2', name: 'Class 1' }], page: { number: 1, size: 200, total: 2 } });
    if (path === '/students') return json(200, { items: students, page: { number: 1, size: 25, total: students.length } });
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  });
}


async function promoPick(p) {
  await p.getByLabel('Year being closed').selectOption('y1');
  await p.locator('label', { hasText: /^Class/ }).locator('select').selectOption('c5');
  await p.locator('label', { hasText: /^Section/ }).locator('select').selectOption('sa');
  await p.getByRole('button', { name: 'Show students' }).click();
  await p.waitForSelector('text=Asha Rao');
}

async function rollOpen(p) {
  await p.waitForSelector('option:has-text("2027-28")', { state: 'attached' });
  await p.getByRole('button', { name: /Continue/ }).click();
  await p.waitForSelector('text=Rollover steps', { state: 'attached' }).catch(() => {});
  await p.waitForSelector('text=Cannot be undone from here');
}

const screens = [
  { name: 'signin', path: '/', signedIn: false, ready: 'text=Sign in' },
  { name: 'home', path: '/', signedIn: true, ready: 'text=Welcome, Asha Verma' },
  { name: 'students', path: '/students', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'students-add', path: '/students', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Add student' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'enquiries', path: '/enquiries', signedIn: true, ready: 'text=Ishaan Verma' },
  { name: 'enquiries-add', path: '/enquiries', signedIn: true, ready: 'text=Ishaan Verma', then: (p) => p.getByRole('button', { name: 'Add enquiry' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'enquiry-discussions', path: '/enquiry-discussions', signedIn: true, ready: 'text=Visited the campus with both parents' },
  { name: 'enquiry-discussions-add', path: '/enquiry-discussions', signedIn: true, ready: 'text=Visited the campus with both parents', then: (p) => p.getByRole('button', { name: 'Add discussion' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'enquiry-edit-notes', path: '/enquiries', signedIn: true, ready: 'text=Ishaan Verma', then: async (p) => { await p.getByRole('button', { name: /^Edit ENQ-101/ }).click(); await p.waitForSelector('text=Visited the campus with both parents'); } },
  { name: 'enquiry-log-contact', path: '/enquiries', signedIn: true, ready: 'text=Ishaan Verma', then: async (p) => { await p.getByRole('button', { name: /^Edit ENQ-101/ }).click(); await p.getByRole('button', { name: 'Log a contact' }).click(); await p.getByRole('dialog', { name: 'Log a contact' }).waitFor(); } },
  { name: 'admission-insights', full: true, path: '/admission-insights', signedIn: true, ready: 'text=From enquiry to a place' },
  { name: 'admission-insights-table', path: '/admission-insights', signedIn: true, ready: 'text=From enquiry to a place', then: (p) => p.getByRole('button', { name: 'Show as a table' }).click().then(() => p.waitForSelector('table:visible')) },
  { name: 'admission-insights-print', full: true, path: '/admission-insights', signedIn: true, print: true, ready: 'text=From enquiry to a place' },
  { name: 'admission-insights-empty', path: '/admission-insights', signedIn: true, insights: 'empty', ready: 'text=No enquiries or registrations here yet' },
  { name: 'admission-insights-error', path: '/admission-insights', signedIn: true, insights: 'error', ready: 'text=could not be loaded' },
  { name: 'registrations', path: '/registrations', signedIn: true, ready: 'text=Ishaan Verma' },
  { name: 'admissions', path: '/admissions', signedIn: true, ready: 'text=Diya Singh' },
  { name: 'admissions-admit', path: '/admissions', signedIn: true, ready: 'text=Diya Singh', then: (p) => p.getByRole('button', { name: /^Admit REG-000043/ }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'rollover-years', path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: (p) => p.waitForSelector('option:has-text("2027-28")', { state: 'attached' }) },
  { name: 'rollover-new-year', path: '/year-rollover', signedIn: true, rollover: 'nonext', ready: 'text=Year being rolled over', then: (p) => p.waitForSelector('text=The new academic year') },
  { name: 'rollover-checklist', full: true, path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: rollOpen },
  { name: 'rollover-preview', full: true, path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: async (p) => { await rollOpen(p); await p.getByRole('button', { name: 'Preview Terms' }).click(); await p.getByRole('button', { name: 'Preview Holidays' }).click(); await p.waitForSelector('text=9 copied rows to check afterwards'); } },
  { name: 'rollover-confirm', path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: async (p) => { await rollOpen(p); await p.getByRole('checkbox', { name: 'Include Make the new year current' }).check(); await p.getByRole('button', { name: /^Run 5 selected steps/ }).click(); await p.waitForSelector('role=alertdialog'); } },
  { name: 'rollover-results', full: true, path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: async (p) => { await rollOpen(p); await p.getByRole('button', { name: /^Run 4 selected steps/ }).click(); await p.waitForSelector('text=Back to the checklist'); } },
  { name: 'rollover-failed', path: '/year-rollover', signedIn: true, rollover: 'failed', ready: 'text=Year being rolled over', then: async (p) => { await rollOpen(p); await p.getByRole('button', { name: /^Run 4 selected steps/ }).click(); await p.waitForSelector('text=Class sections did not run'); } },
  { name: 'rollover-history', path: '/year-rollover', signedIn: true, rollover: 'ready', ready: 'text=Year being rolled over', then: async (p) => { await p.getByRole('button', { name: 'History' }).click(); await p.waitForSelector('text=Blocked: 2027-28 has no class sections'); } },
  { name: 'promotions-step1', path: '/promotions', signedIn: true, promo: 'draft', ready: 'text=Which class section?', then: promoPick },
  { name: 'promotions-step2', path: '/promotions', signedIn: true, promo: 'problem', ready: 'text=Which class section?', then: async (p) => { await promoPick(p); await p.getByRole('button', { name: /Save and continue/ }).click(); await p.waitForSelector('text=Roll numbers in'); await p.getByRole('button', { name: 'Preview' }).click(); await p.waitForSelector('text=needs attention'); } },
  { name: 'promotions-step2-ready', path: '/promotions', signedIn: true, promo: 'draft', ready: 'text=Which class section?', then: async (p) => { await promoPick(p); await p.getByRole('button', { name: /Save and continue/ }).click(); await p.waitForSelector('text=Roll numbers in'); await p.getByRole('button', { name: 'Preview' }).click(); await p.waitForSelector('text=Ready:'); } },
  { name: 'promotions-done', path: '/promotions', signedIn: true, promo: 'committed', ready: 'text=Which class section?', then: async (p) => { await promoPick(p); await p.waitForSelector('text=Committed on'); } },
  { name: 'promotions-undo-ask', path: '/promotions', signedIn: true, promo: 'committed', ready: 'text=Which class section?', then: async (p) => { await promoPick(p); await p.getByRole('button', { name: /Undo this promotion/ }).click(); await p.waitForSelector('role=alertdialog'); } },
  { name: 'promotions-undo-refused', path: '/promotions', signedIn: true, promo: 'committed', ready: 'text=Which class section?', then: async (p) => { await promoPick(p); await p.getByRole('button', { name: /Undo this promotion/ }).click(); await p.getByRole('textbox', { name: 'Why are you undoing it?' }).fill('Wrong year'); await p.getByRole('button', { name: 'Undo promotion' }).click(); await p.waitForSelector('text=can no longer be undone'); } },
  { name: 'promotions-history', path: '/promotions', signedIn: true, promo: 'draft', ready: 'text=Which class section?', then: async (p) => { await p.getByRole('button', { name: 'History' }).click(); await p.waitForSelector('text=Class 7 · Section A'); } },
  { name: 'student-identity', path: '/student-identity', signedIn: true, ready: 'text=No student chosen' },
  { name: 'student-identity-card', full: true, path: '/student-identity', signedIn: true, ready: 'text=No student chosen', then: identityFind },
  { name: 'student-identity-hidden', full: true, path: '/student-identity', signedIn: true, identity: 'hidden', ready: 'text=No student chosen', then: identityFind },
  { name: 'student-identity-print', full: true, path: '/student-identity', signedIn: true, print: true, ready: 'text=No student chosen', then: identityFind },
  { name: 'student-identity-empty', path: '/student-identity', signedIn: true, identity: 'empty', ready: 'text=No student chosen', then: async (p) => { await p.getByLabel('Name or registration code').fill('Zzz'); await p.waitForSelector('text=No student matches'); } },
  { name: 'student-identity-error', path: '/student-identity', signedIn: true, identity: 'error', ready: 'text=No student chosen', then: async (p) => { await p.getByLabel('Name or registration code').fill('Ash'); await p.waitForSelector('text=could not be completed'); } },
  { name: 'student-identity-card-error', path: '/student-identity', signedIn: true, identity: 'cardError', ready: 'text=No student chosen', then: async (p) => { await p.getByLabel('Name or registration code').fill('Ash'); await p.getByRole('button', { name: /Asha Rao/ }).click(); await p.waitForSelector('text=card could not be loaded'); } },
  { name: 'transfers', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'transfers-add', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Request transfer' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transfers-add-other-error', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: 'Request transfer' }).click(); const d = p.getByRole('dialog', { name: 'Request a transfer' }); await d.getByRole('combobox', { name: 'Reason *' }).selectOption('other'); await d.getByLabel('Note *').fill('Moving'); await d.getByLabel('Note *').fill(''); await d.getByRole('button', { name: 'Request transfer' }).click(); await d.getByText('Tell us the reason when you choose Other.').waitFor(); } },
  { name: 'transfers-add-conflict', path: '/transfers', signedIn: true, transfers: 'conflict', ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: 'Request transfer' }).click(); const d = p.getByRole('dialog', { name: 'Request a transfer' }); await d.getByRole('option', { name: /Asha Rao/ }).waitFor({ state: 'attached' }); await d.getByRole('combobox', { name: 'Student results' }).selectOption({ label: 'Asha Rao (R-0001) · Class 5 A' }); await d.getByRole('combobox', { name: 'Reason *' }).selectOption('health'); await d.getByRole('button', { name: 'Request transfer' }).click(); await d.getByRole('alert').waitFor(); } },
  { name: 'transfers-edit', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Edit Kabir Mehta/ }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transfers-detail-requested', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View Kabir Mehta/ }).click().then(() => p.waitForSelector('[data-testid=transfer-detail]')) },
  { name: 'transfers-detail-completed', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View Asha Rao/ }).click().then(() => p.waitForSelector('[data-testid=transfer-detail]')) },
  { name: 'transfers-detail-rejected', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View Ishaan Verma/ }).click().then(() => p.waitForSelector('[data-testid=transfer-detail]')) },
  { name: 'transfers-complete-confirm', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Complete transfer of Meera Iyer/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'transfers-cancel-confirm', path: '/transfers', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Cancel transfer of Kabir Mehta/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'transfers-empty', path: '/transfers', signedIn: true, transfers: 'empty', ready: 'text=No transfers yet' },
  { name: 'transfers-error', path: '/transfers', signedIn: true, transfers: 'error', ready: 'text=could not be loaded' },
  { name: 'electives', path: '/student-electives', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'electives-edit', path: '/student-electives', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Edit subjects of Kabir Mehta' }).click().then(() => p.waitForSelector('role=checkbox[name="Biology"]')) },
  { name: 'electives-request-change', path: '/student-electives', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Request a change for Asha Rao' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'electives-remove-confirm', path: '/student-electives', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Remove choice of Kabir Mehta' }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'electives-roster', full: true, promo: 'draft', path: '/student-electives', signedIn: true, ready: 'text=Kabir Mehta', then: elRosterOpen },
  { name: 'attendance-insights', path: '/attendance-insights', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'capture-attendance', path: '/capture-attendance', signedIn: true, ready: 'text=Show students', then: capOpen },
  { name: 'electives-empty', path: '/student-electives', signedIn: true, electives: 'empty', ready: 'text=No elective choices yet' },
  { name: 'electives-error', path: '/student-electives', signedIn: true, electives: 'error', ready: 'text=could not be loaded' },
  { name: 'elective-changes', path: '/student-elective-changes', signedIn: true, ready: 'text=Wants to study medicine' , then: (p) => p.waitForSelector('text=Too late in the term') },
  { name: 'elective-changes-cancel', path: '/student-elective-changes', signedIn: true, ready: 'text=Wants to study medicine', then: (p) => p.getByRole('button', { name: 'Cancel the request for Kabir Mehta' }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'elective-changes-empty', path: '/student-elective-changes', signedIn: true, electives: 'empty', ready: 'text=No change requests yet' },
  { name: 'conduct', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'conduct-add', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Add conduct record' }).click().then(() => p.waitForSelector('role=dialog[name="Add conduct record"]')) },
  { name: 'conduct-add-errors', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: 'Add conduct record' }).click(); const d = p.getByRole('dialog', { name: 'Add conduct record' }); await d.getByRole('button', { name: 'Add record' }).click(); await d.getByText('Choose the student.').waitFor(); } },
  { name: 'conduct-edit', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Edit conduct record of Kabir Mehta/ }).click().then(() => p.waitForSelector('role=dialog[name="Edit conduct record"]')) },
  { name: 'conduct-detail', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View conduct record of Meera Iyer/ }).click().then(() => p.waitForSelector('[data-testid=conduct-detail]')) },
  { name: 'conduct-delete-confirm', path: '/student-conduct', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Delete conduct record of Kabir Mehta/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'conduct-empty', path: '/student-conduct', signedIn: true, conduct: 'empty', ready: 'text=No conduct records yet' },
  { name: 'conduct-error', path: '/student-conduct', signedIn: true, conduct: 'error', ready: 'text=could not be loaded' },
  { name: 'pauses', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'pauses-add', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Pause a student' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'pauses-add-other-error', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: 'Pause a student' }).click(); const d = p.getByRole('dialog', { name: 'Pause a student' }); await d.getByRole('combobox', { name: 'Reason *' }).selectOption('other'); await d.getByRole('button', { name: 'Pause student' }).click(); await d.getByText('Tell us the reason when you choose Other.').waitFor(); } },
  { name: 'pauses-add-conflict', path: '/student-pauses', signedIn: true, pauses: 'conflict', ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: 'Pause a student' }).click(); const d = p.getByRole('dialog', { name: 'Pause a student' }); await d.getByRole('option', { name: /Asha Rao/ }).waitFor({ state: 'attached' }); await d.getByRole('combobox', { name: 'Student results' }).selectOption({ label: 'Asha Rao (R-0001) · Class 5 A' }); await d.getByRole('combobox', { name: 'Reason *' }).selectOption('illness'); await d.getByRole('button', { name: 'Pause student' }).click(); await d.getByRole('alert').waitFor(); } },
  { name: 'pauses-edit', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Edit pause of Kabir Mehta/ }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'pauses-detail-active', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View pause of Kabir Mehta/ }).click().then(() => p.waitForSelector('[data-testid=pause-detail]')) },
  { name: 'pauses-detail-overdue', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View pause of Meera Iyer/ }).click().then(() => p.waitForSelector('[data-testid=pause-detail]')) },
  { name: 'pauses-detail-ended', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^View pause of Asha Rao/ }).click().then(() => p.waitForSelector('[data-testid=pause-detail]')) },
  { name: 'pauses-back-confirm', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Mark Kabir Mehta/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'pauses-cancel-confirm', path: '/student-pauses', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: /^Cancel pause of Kabir Mehta/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'pauses-empty', path: '/student-pauses', signedIn: true, pauses: 'empty', ready: 'text=No pauses yet' },
  { name: 'pauses-error', path: '/student-pauses', signedIn: true, pauses: 'error', ready: 'text=could not be loaded' },
  { name: 'go-live', path: '/go-live', signedIn: true, ready: 'text=Go-live is blocked' },
  { name: 'control-tower', path: '/control-tower', signedIn: true, ready: 'text=Students and guardians' },
  { name: 'control-tower-detail-blocked', path: '/control-tower', signedIn: true, ready: 'text=Students and guardians', then: (p) => p.getByRole('button', { name: 'Details of Fees' }).click().then(() => p.waitForSelector('[data-testid=domain-detail]')) },
  { name: 'control-tower-detail-progress', path: '/control-tower', signedIn: true, ready: 'text=Students and guardians', then: (p) => p.getByRole('button', { name: 'Details of Students and guardians' }).click().then(() => p.waitForSelector('[data-testid=domain-detail]')) },
  { name: 'control-tower-empty', path: '/control-tower', signedIn: true, tower: 'empty', ready: 'text=No data areas to track yet' },
  { name: 'control-tower-error', path: '/control-tower', signedIn: true, tower: 'error', ready: 'text=could not be loaded' },
  { name: 'control-tower-denied', path: '/control-tower', signedIn: true, tower: 'denied', ready: 'text=do not have access to the control tower' },
  { name: 'alumni', path: '/alumni', signedIn: true, ready: 'text=Farid Khan' },
  { name: 'alumni-detail-transferred', path: '/alumni', signedIn: true, ready: 'text=Farid Khan', then: (p) => p.getByRole('button', { name: /^View details of Tara Nair/ }).click().then(() => p.waitForSelector('[data-testid=alumni-detail]')) },
  { name: 'alumni-detail-graduated', path: '/alumni', signedIn: true, ready: 'text=Farid Khan', then: (p) => p.getByRole('button', { name: /^View details of Farid Khan/ }).click().then(() => p.waitForSelector('[data-testid=alumni-detail]')) },
  { name: 'alumni-detail-unknown-date', path: '/alumni', signedIn: true, ready: 'text=Farid Khan', then: (p) => p.getByRole('button', { name: /^View details of Manu Joshi/ }).click().then(() => p.waitForSelector('[data-testid=alumni-detail]')) },
  { name: 'alumni-empty', path: '/alumni', signedIn: true, alumni: 'empty', ready: 'text=No alumni yet' },
  { name: 'alumni-error', path: '/alumni', signedIn: true, alumni: 'error', ready: 'text=could not be loaded' },
  { name: 'transfer-certificate', full: true, path: '/transfers/t3/certificate', signedIn: true, ready: 'role=heading[name="Transfer Certificate"]' },
  { name: 'transfer-certificate-print', full: true, path: '/transfers/t3/certificate', signedIn: true, print: true, a4: true, ready: 'role=heading[name="Transfer Certificate"]' },
  { name: 'transfer-certificate-not-completed', path: '/transfers/t1/certificate', signedIn: true, transfers: 'notcompleted', ready: 'text=No certificate yet' },
  { name: 'registrations-add', path: '/registrations', signedIn: true, ready: 'text=Ishaan Verma', then: (p) => p.getByRole('button', { name: 'Add registration' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'enquiries-register', path: '/enquiries', signedIn: true, ready: 'text=Ishaan Verma', then: (p) => p.getByRole('button', { name: /^Register ENQ-102/ }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'users', path: '/users', signedIn: true, ready: 'text=Ravi Nair' },
  { name: 'users-invite-link', path: '/users', signedIn: true, ready: 'text=Ravi Nair', then: async (p) => { await p.getByRole('button', { name: 'Add user' }).click(); await p.getByLabel('Username').fill('r.nair2'); await p.getByLabel('Display name').fill('Ravi Nair'); await p.getByRole('button', { name: 'Add and get invite link' }).click(); await p.waitForSelector('[data-testid=one-time-link]'); } },
  { name: 'accept-invite', path: '/accept-invite?token=abc', signedIn: false, ready: 'text=Set your password' },
  { name: 'roles', path: '/roles', signedIn: true, ready: 'text=Front office' },
  { name: 'role-matrix', path: '/roles', signedIn: true, ready: 'text=Front office', then: async (p) => { await p.getByRole('button', { name: 'Edit Front office' }).click(); await p.waitForSelector('text=Who students reaches', { state: 'attached' }).catch(() => {}); await p.getByRole('checkbox', { name: 'Delete Students' }).click(); } },
  { name: 'mfa-verify', path: '/', signedIn: false, mfa: 'verify', ready: 'text=Sign in', then: async (p) => { await (async (p) => { await p.getByLabel('Username').fill('asha.verma'); await p.getByLabel('Password', { exact: true }).fill('a long password'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.waitForSelector('#signin-title'); })(p); await p.waitForSelector('text=Enter your code'); } },
  { name: 'mfa-setup', path: '/', signedIn: false, mfa: 'setup', ready: 'text=Sign in', then: async (p) => { await (async (p) => { await p.getByLabel('Username').fill('asha.verma'); await p.getByLabel('Password', { exact: true }).fill('a long password'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.waitForSelector('#signin-title'); })(p); await p.waitForSelector('text=Set up two-step sign-in'); } },
  { name: 'profile-mfa', path: '/profile', signedIn: true, ready: 'text=Two-step sign-in' },
  { name: 'class-assignments', path: '/class-assignments', signedIn: true, ready: 'text=Class 8 A (2026-27)' },
  { name: 'parent-accounts', path: '/parent-accounts', signedIn: true, ready: 'text=Kabir Kumar' },
  { name: 'parent-link-sheet', path: '/parent-accounts', signedIn: true, ready: 'text=Kabir Kumar', then: (p) => p.getByRole('button', { name: 'Link an account' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'appearance', path: '/appearance', signedIn: true, ready: 'text=Design style' },
  { name: 'appearance-modern-teal', path: '/appearance', signedIn: true, ready: 'text=Design style', then: async (p) => { await p.getByRole('radio', { name: /Modern/ }).click(); await p.getByRole('radio', { name: 'Teal' }).click(); } },
  { name: 'appearance-contrast-dark', path: '/profile', signedIn: true, ready: 'text=Light or dark', then: async (p) => { await p.getByRole('radio', { name: 'Dark' }).click(); } },
  { name: 'console-signin', path: '/console', signedIn: false, ready: 'text=Platform sign-in' },
  { name: 'console-institutes', path: '/console', signedIn: true, ready: 'text=Gurukul Vidyalaya, Pune' },
  { name: 'console-new', path: '/console/new', signedIn: true, ready: 'text=New institute', then: async (p) => { await p.getByLabel(/^School name/).fill('Delhi Public School, Dwarka'); } },
  { name: 'console-detail', path: '/console/institutes/i1', signedIn: true, ready: 'text=Save modules' },
  { name: 'support-visit-banner', path: '/support-visit?code=' + 'c'.repeat(64), signedIn: false, ready: 'text=Read-only support visit' },
  { name: 'support-visit-users', path: '/support-visit?code=' + 'c'.repeat(64), signedIn: false, ready: 'text=Read-only support visit', then: async (p) => { const menu = p.getByRole('button', { name: 'Open menu' }); if (await menu.isVisible()) await menu.click(); await p.getByRole('link', { name: 'Users' }).last().click(); await p.waitForSelector('text=Ravi Nair'); } },
  { name: 'console-visit-dialog', path: '/console/institutes/i1', signedIn: true, ready: 'text=Save modules', then: async (p) => { await p.getByRole('button', { name: /View as school/ }).click(); await p.getByRole('textbox', { name: 'Reason' }).fill('Fees report shows the wrong total for class 5'); } },
  { name: 'console-team', path: '/console/team', signedIn: true, ready: 'text=Kabir Rao' },
  { name: 'console-accept-invite', path: '/console/accept-invite?token=abc', signedIn: false, ready: 'text=Set your password' },
  { name: 'student-edit-photo', path: '/students', signedIn: true, ready: 'text=Kabir Mehta', then: async (p) => { await p.getByRole('button', { name: /^Edit Kabir Mehta/ }).click(); await p.waitForSelector('text=Change photo'); } },
  { name: 'notifications-panel', path: '/', signedIn: true, ready: 'text=Welcome, Asha Verma', then: async (p) => { await p.getByRole('button', { name: 'Notifications' }).click(); await p.waitForSelector('text=Student import finished'); } },
  { name: 'approvals-inbox', path: '/approvals', signedIn: true, ready: 'text=Late fee waiver' },
  { name: 'approvals-mine', path: '/approvals?tab=mine', signedIn: true, ready: 'text=Hardship concession for Anaya Kumar' },
  { name: 'approval-detail', path: '/approvals?id=ap1', signedIn: true, ready: 'text=Your decision' },
  { name: 'approval-reject-error', path: '/approvals?id=ap1', signedIn: true, ready: 'text=Your decision', then: (p) => p.getByRole('button', { name: 'Reject' }).click().then(() => p.waitForSelector('text=Say why you are rejecting')) },
  { name: 'handovers', path: '/approvals?tab=handovers', signedIn: true, ready: 'text=Away at a conference in Hyderabad' },
  { name: 'handovers-empty', path: '/approvals?tab=handovers', signedIn: true, empty: true, ready: 'text=You have not handed your approvals to anyone' },
  { name: 'handover-new', path: '/approvals?tab=handovers', signedIn: true, ready: 'text=Away at a conference in Hyderabad', then: async (p) => { await p.getByRole('button', { name: /Hand over my approvals/ }).click(); await p.getByLabel(/^Colleague \*$/).fill('Pri'); await p.waitForSelector('option:has-text("Priya Sharma")', { state: 'attached' }); await p.getByLabel('Colleague results').selectOption({ label: 'Priya Sharma (Registrar)' }); await p.getByLabel(/^Ends/).fill(new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 16)); await p.getByLabel(/Reason/).fill('Away at a conference'); } },
  { name: 'handover-too-long', path: '/approvals?tab=handovers', signedIn: true, ready: 'text=Away at a conference in Hyderabad', then: async (p) => { await p.getByRole('button', { name: /Hand over my approvals/ }).click(); await p.getByLabel(/^Ends/).fill(new Date(Date.now() + 120 * 864e5).toISOString().slice(0, 16)); await p.getByRole('button', { name: 'Hand over', exact: true }).click(); await p.waitForSelector('text=Choose the colleague'); } },
  { name: 'handover-no-rights', path: '/approvals?tab=handovers', signedIn: true, denied: true, ready: 'text=Away at a conference in Hyderabad', then: async (p) => { await p.getByRole('button', { name: /Hand over my approvals/ }).click(); await p.getByLabel(/^Colleague \*$/).fill('Ravi'); await p.waitForSelector('option:has-text("Ravi Nair")', { state: 'attached' }); await p.getByLabel('Colleague results').selectOption({ index: 1 }); await p.getByLabel(/^Ends/).fill(new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 16)); await p.getByRole('button', { name: 'Hand over', exact: true }).click(); await p.waitForSelector('text=only when you can decide some yourself'); } },
  { name: 'handover-end-confirm', path: '/approvals?tab=handovers', signedIn: true, ready: 'text=Away at a conference in Hyderabad', then: async (p) => { await p.getByRole('button', { name: /End handover to Kavita Rao now/ }).click(); await p.waitForSelector('role=alertdialog'); } },
  { name: 'approvals-bulk-selected', path: '/approvals', signedIn: true, ready: 'text=Late fee waiver', then: async (p) => { await p.getByRole('checkbox', { name: /Kabir Kumar/ }).check(); await p.getByRole('checkbox', { name: /Ishaan Verma/ }).check(); await p.waitForSelector('text=2 selected'); } },
  { name: 'approvals-bulk-confirm', path: '/approvals', signedIn: true, ready: 'text=Late fee waiver', then: async (p) => { await p.getByRole('checkbox', { name: /Kabir Kumar/ }).check(); await p.getByRole('button', { name: 'Approve 1' }).click(); await p.waitForSelector('role=alertdialog'); } },
  { name: 'approvals-type-filter', path: '/approvals', signedIn: true, ready: 'text=Late fee waiver', then: async (p) => { await p.getByRole('button', { name: /^Transfer certificate 1$/ }).click(); await p.waitForSelector('text=Ishaan Verma'); } },
  { name: 'approvals-not-permitted', path: '/approvals', signedIn: true, forbidden: true, ready: 'text=You do not have access to approvals' },
  { name: 'notifications-page', path: '/notifications', signedIn: true, ready: 'text=Student import finished' },
  { name: 'notifications-unread', path: '/notifications', signedIn: true, ready: 'text=Student import finished', then: async (p) => { await p.getByRole('button', { name: 'Unread', exact: true }).click(); await p.waitForSelector('text=Your password was reset'); } },
  { name: 'notifications-empty', path: '/notifications', signedIn: true, notif: 'empty', ready: 'text=You are all caught up' },
  { name: 'notifications-error', path: '/notifications', signedIn: true, notif: 'error', ready: 'text=We could not load your notifications' },
  { name: 'notifications-denied', path: '/notifications', signedIn: true, notif: 'denied', ready: 'text=Notifications are not available here' },
  { name: 'approvals-empty', path: '/approvals', signedIn: true, empty: true, ready: 'text=Nothing is waiting for you' },
  { name: 'fee-categories', path: '/fee-categories', signedIn: true, ready: 'text=Tuition' },
  { name: 'fee-categories-add', path: '/fee-categories', signedIn: true, ready: 'text=Tuition', then: (p) => p.getByRole('button', { name: 'Add fee category' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'fee-types', path: '/fee-types', signedIn: true, ready: 'text=Tuition fee' },
  { name: 'fee-types-add', path: '/fee-types', signedIn: true, ready: 'text=Tuition fee', then: (p) => p.getByRole('button', { name: 'Add fee type' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'fee-collection', path: '/fee-collection', signedIn: true, ready: 'text=Choose a fee schedule', then: async (p) => { await p.getByRole('combobox').nth(0).selectOption({ index: 1 }); await p.getByRole('combobox').nth(1).selectOption({ index: 1 }); await p.getByRole('combobox').nth(2).selectOption({ index: 1 }); await p.getByRole('button', { name: /Collect/ }).click(); await p.waitForSelector('text=Total due'); } },
  { name: 'student-concessions', path: '/student-concessions', signedIn: true, ready: 'text=Asha Rao' },
  { name: 'payments', path: '/payments', signedIn: true, ready: 'text=RCT-2026-000002' },
  { name: 'payments-detail', path: '/payments', signedIn: true, ready: 'text=RCT-2026-000002', then: (p) => p.getByRole('button', { name: 'Open receipt RCT-2026-000002' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-fees', path: '/transport-fees', signedIn: true, ready: 'text=VAN-KM' },
  { name: 'transport-fees-add-route', path: '/transport-fees', signedIn: true, ready: 'text=VAN-KM', then: async (p) => { await p.getByRole('button', { name: 'Add transport fee' }).click(); await p.getByLabel('Applies to *').selectOption('route'); await p.waitForSelector('text=East Delhi loop (R-01)', { state: 'attached' }); } },
  { name: 'transport-fees-route-required', path: '/transport-fees', signedIn: true, ready: 'text=VAN-KM', then: async (p) => { await p.getByRole('button', { name: 'Add transport fee' }).click(); await p.getByLabel('Code *').fill('R-NEW'); await p.getByLabel('Amount (₹) *').fill('900'); await p.getByLabel('Effective from *').fill('2026-04-01'); await p.getByLabel('Applies to *').selectOption('route'); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=Choose the route.'); } },
  { name: 'transport-fees-add-stop', path: '/transport-fees', signedIn: true, ready: 'text=VAN-KM', then: async (p) => { await p.getByRole('button', { name: 'Add transport fee' }).click(); await p.getByLabel('Applies to *').selectOption('stop'); await p.waitForSelector('text=Laxmi Nagar Chowk (ST-01)', { state: 'attached' }); } },
  { name: 'transport-fees-edit-unlinked', path: '/transport-fees', signedIn: true, ready: 'text=RING-ROAD', then: (p) => p.getByRole('button', { name: 'Edit RING-ROAD' }).click().then(() => p.waitForSelector('text=Choose the route it means')) },
  { name: 'transport-fees-edit-inactive-route', path: '/transport-fees', signedIn: true, ready: 'text=NORTH-OLD', then: (p) => p.getByRole('button', { name: 'Edit NORTH-OLD' }).click().then(() => p.waitForSelector('text=North loop (R-09), inactive', { state: 'attached' })) },
  { name: 'transport-fees-edit-inactive-stop', path: '/transport-fees', signedIn: true, ready: 'text=MANDI-GATE', then: (p) => p.getByRole('button', { name: 'Edit MANDI-GATE' }).click().then(() => p.waitForSelector('text=Old Mandi Gate (ST-09), inactive', { state: 'attached' })) },
  { name: 'transport-fees-stop-inactive', path: '/transport-fees', signedIn: true, transport: 'inactive', ready: 'text=VAN-KM', then: async (p) => { await p.getByRole('button', { name: 'Add transport fee' }).click(); await p.getByLabel('Code *').fill('S-NEW'); await p.getByLabel('Amount (₹) *').fill('700'); await p.getByLabel('Effective from *').fill('2026-04-01'); await p.getByLabel('Applies to *').selectOption('stop'); await p.waitForSelector('text=Laxmi Nagar Chowk (ST-01)', { state: 'attached' }); await p.getByLabel('Stop results').selectOption('transportStops1'); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=This stop is inactive. Choose an active stop.'); } },
  { name: 'transport-fees-no-trn', path: '/transport-fees', signedIn: true, transport: 'no-trn', ready: 'text=VAN-KM', then: async (p) => { await p.getByRole('button', { name: 'Add transport fee' }).click(); await p.getByLabel('Applies to *').selectOption('route'); await p.waitForSelector('text=Route or stop name'); } },
  { name: 'transport-fees-empty', path: '/transport-fees', signedIn: true, transport: 'empty', ready: 'text=No transport fees yet' },
  { name: 'transport-fees-error', path: '/transport-fees', signedIn: true, transport: 'error', ready: 'text=Try again' },
  { name: 'transport-fees-no-access', path: '/transport-fees', signedIn: true, transport: 'no-access', ready: 'text=Not available' },
  { name: 'registration-payments', path: '/registration-payments', signedIn: true, ready: 'text=REG-2026-000002' },
  { name: 'payment-declarations', path: '/payment-declarations', signedIn: true, ready: 'text=ACK-000003', then: (p) => p.getByRole('button', { name: 'Open ACK-000003' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'gateway-status', path: '/payment-gateway-status', signedIn: true, ready: 'text=GW-9F2C41A07B3E55D1', then: (p) => p.getByRole('button', { name: 'Open GW-9F2C41A07B3E55D1' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'fee-register', path: '/student-fee-collection-registers?scheduleId=fs1', signedIn: true, ready: 'text=Meera Iyer' },
  { name: 'fee-insights', path: '/fee-insights', signedIn: true, ready: 'text=Month by month' },
  { name: 'payment-refunds', path: '/payment-refunds', signedIn: true, ready: 'text=RFD-2026-000002' },
  { name: 'student-fee-elections', path: '/student-fee-elections', signedIn: true, ready: 'text=Kabir Mehta' },
  { name: 'student-fee-elections-add', path: '/student-fee-elections', signedIn: true, ready: 'text=Kabir Mehta', then: (p) => p.getByRole('button', { name: 'Add fee election' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'fee-structures', path: '/fee-structures', signedIn: true, ready: 'text=Choose a class to see', then: async (p) => { await p.getByRole('combobox').nth(1).selectOption({ index: 1 }); await p.waitForSelector('text=Bus fee'); } },
  { name: 'fee-schedules', path: '/fee-schedules', signedIn: true, ready: 'text=Term 1' },
  { name: 'fee-schedules-add', path: '/fee-schedules', signedIn: true, ready: 'text=Term 1', then: (p) => p.getByRole('button', { name: 'Add fee schedule' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'late-fee-rules', path: '/late-fee-rules', signedIn: true, ready: 'text=LATE-10' },
  { name: 'concession-types', path: '/concession-types', signedIn: true, ready: 'text=Sibling' },
  { name: 'concession-types-add', path: '/concession-types', signedIn: true, ready: 'text=Sibling', then: (p) => p.getByRole('button', { name: 'Add concession type' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'student-absences', path: '/student-absences', signedIn: true, ready: 'text=ABS-000001' },
  { name: 'student-absences-add', path: '/student-absences', signedIn: true, ready: 'text=ABS-000001', then: (p) => p.getByRole('button', { name: 'Add absence report' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'attendance-registers', path: '/attendance-registers', signedIn: true, ready: 'text=ATR-000001' },
  { name: 'attendance-registers-add', path: '/attendance-registers', signedIn: true, ready: 'text=ATR-000001', then: (p) => p.getByRole('button', { name: 'Add register' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'attendance-statuses', path: '/attendance-statuses', signedIn: true, ready: 'text=Present' },
  { name: 'attendance-statuses-add', path: '/attendance-statuses', signedIn: true, ready: 'text=Present', then: (p) => p.getByRole('button', { name: 'Add status' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'entity-configs', path: '/entity-configs', signedIn: true, ready: 'text=Red House' },
  { name: 'entity-configs-add', path: '/entity-configs', signedIn: true, ready: 'text=Red House', then: (p) => p.getByRole('button', { name: 'Add entry' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'duty-types', path: '/duty-types', signedIn: true, ready: 'text=Morning gate duty' },
  { name: 'duty-types-add', path: '/duty-types', signedIn: true, ready: 'text=Morning gate duty', then: (p) => p.getByRole('button', { name: 'Add duty type' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'duty-rosters', path: '/duty-rosters', signedIn: true, ready: 'text=Monday gate rota' },
  { name: 'duty-rosters-add', path: '/duty-rosters', signedIn: true, ready: 'text=Monday gate rota', then: (p) => p.getByRole('button', { name: 'Add duty roster' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'duty-rosters-edit', path: '/duty-rosters', signedIn: true, ready: 'text=Monday gate rota', then: (p) => p.getByRole('button', { name: 'Edit Monday gate rota' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'duty-types-error', path: '/duty-types', signedIn: true, duty: 'error', ready: 'text=The list could not be loaded' },
  { name: 'duty-assignments', path: '/duty-assignments', signedIn: true, ready: 'text=Ravi Nair' },
  { name: 'duty-assignments-empty', path: '/duty-assignments', signedIn: true, duty: 'empty', ready: 'text=No duty assignments yet' },
  { name: 'duty-rosters-staff-order', path: '/duty-rosters', signedIn: true, ready: 'text=Monday gate rota', then: (p) => p.getByRole('button', { name: 'Edit Monday gate rota' }).click().then(() => p.waitForSelector('text=1st')) },
  { name: 'duty-assignments-from-roster', path: '/duty-assignments', signedIn: true, ready: 'text=From roster', then: (p) => p.getByRole('button', { name: /^Edit Morning gate duty for Ravi Nair/ }).click().then(() => p.waitForSelector('role=note')) },
  { name: 'users-edit-staff-type', path: '/users', signedIn: true, ready: 'text=Ravi Nair', then: (p) => p.getByRole('button', { name: 'Edit Ravi Nair' }).click().then(() => p.getByLabel('Staff type').waitFor()) },
  { name: 'duty-assignments-add', path: '/duty-assignments', signedIn: true, ready: 'text=Ravi Nair', then: (p) => p.getByRole('button', { name: 'Add duty assignment' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-stops', path: '/transport-stops', signedIn: true, ready: 'text=Laxmi Nagar Chowk' },
  { name: 'transport-stops-add', path: '/transport-stops', signedIn: true, ready: 'text=Laxmi Nagar Chowk', then: (p) => p.getByRole('button', { name: 'Add stop' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-routes', path: '/transport-routes', signedIn: true, ready: 'text=East Delhi loop' },
  { name: 'transport-routes-add', path: '/transport-routes', signedIn: true, ready: 'text=East Delhi loop', then: (p) => p.getByRole('button', { name: 'Add route' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-vehicles', path: '/transport-vehicles', signedIn: true, ready: 'text=BUS-07' },
  { name: 'transport-vehicles-add', path: '/transport-vehicles', signedIn: true, ready: 'text=BUS-07', then: (p) => p.getByRole('button', { name: 'Add vehicle' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-routes-edit', path: '/transport-routes', signedIn: true, ready: 'text=East Delhi loop', then: (p) => p.getByRole('button', { name: 'Edit East Delhi loop' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'transport-stops-empty', path: '/transport-stops', signedIn: true, transport: 'empty', ready: 'text=No transport stops yet' },
  { name: 'transport-vehicles-error', path: '/transport-vehicles', signedIn: true, transport: 'error', ready: 'text=Try again' },
  { name: 'route-stops', path: '/transport-route-stop-mappings?routeId=transportRoutes1', signedIn: true, ready: 'text=Preet Vihar Market (ST-02)' },
  { name: 'route-stops-add', path: '/transport-route-stop-mappings', signedIn: true, ready: 'text=Preet Vihar Market (ST-02)', then: (p) => p.getByRole('button', { name: 'Add route stop' }).click().then(() => p.waitForSelector('text=Leave 0 to add the stop at the end')) },
  { name: 'route-stops-empty', path: '/transport-route-stop-mappings', signedIn: true, transport: 'empty', ready: 'text=No route stops yet' },
  { name: 'route-stops-no-access', path: '/transport-route-stop-mappings', signedIn: true, transport: 'no-access', ready: 'text=Not available' },
  { name: 'route-vehicles', path: '/transport-route-vehicle-mappings', signedIn: true, ready: 'text=1 other vehicle on this route' },
  { name: 'route-vehicles-overlap', path: '/transport-route-vehicle-mappings', signedIn: true, ready: 'text=BUS-07 · DL 1P C 4521', then: async (p) => { await p.getByRole('button', { name: 'Edit BUS-07 on East Delhi loop' }).click(); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=already runs route R-02'); } },
  { name: 'route-vehicles-error', path: '/transport-route-vehicle-mappings', signedIn: true, transport: 'error', ready: 'text=Try again' },
  { name: 'transport-vehicles-edit', path: '/transport-vehicles', signedIn: true, ready: 'text=BUS-07', then: (p) => p.getByRole('button', { name: 'Edit BUS-07' }).click().then(() => p.waitForSelector('text=PUC certificate valid until')) },
  { name: 'transport-stops-delete-in-use', path: '/transport-stops', signedIn: true, ready: 'text=Laxmi Nagar Chowk', then: async (p) => { await p.getByRole('button', { name: 'Delete Laxmi Nagar Chowk' }).click(); await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click(); await p.waitForSelector('text=A transport fee rate applies to this stop'); } },
  { name: 'transport-routes-delete-in-use', path: '/transport-routes', signedIn: true, ready: 'text=East Delhi loop', then: async (p) => { await p.getByRole('button', { name: 'Delete East Delhi loop' }).click(); await p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click(); await p.waitForSelector('text=Stops or vehicles are still on this route'); } },
  { name: 'examination-types', path: '/examination-types', signedIn: true, ready: 'text=Half-yearly' },
  { name: 'examination-types-add', path: '/examination-types', signedIn: true, ready: 'text=Half-yearly', then: (p) => p.getByRole('button', { name: 'Add examination type' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'examination-types-edit', path: '/examination-types', signedIn: true, ready: 'text=Half-yearly', then: (p) => p.getByRole('button', { name: 'Edit Half-yearly' }).click().then(() => p.waitForSelector('role=option[name="Five-point scale (FIVE)"]', { state: 'attached' })) },
  { name: 'grade-scales', path: '/grade-scales', signedIn: true, ready: 'text=Nine-point scale' },
  { name: 'grade-scales-delete-in-use', path: '/grade-scales', signedIn: true, ready: 'text=Nine-point scale', then: (p) => p.getByRole('button', { name: 'Delete Nine-point scale' }).click().then(() => p.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()).then(() => p.waitForSelector('role=alertdialog >> role=alert')) },
  { name: 'grade-scales-add', path: '/grade-scales', signedIn: true, ready: 'text=Nine-point scale', then: (p) => p.getByRole('button', { name: 'Add grade scale' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'grade-bands', path: '/grade-scales/bands?scaleId=gs1', signedIn: true, ready: 'text=Outstanding' },
  { name: 'grade-bands-add', path: '/grade-scales/bands?scaleId=gs1', signedIn: true, ready: 'text=Outstanding', then: (p) => p.getByRole('button', { name: 'Add band' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'examinations', path: '/examinations', signedIn: true, ready: 'text=Unit test 1: Mathematics' },
  { name: 'examinations-edit', path: '/examinations', signedIn: true, ready: 'text=Unit test 1: Mathematics', then: (p) => p.getByRole('button', { name: /^Edit Annual: Science/ }).click().then(() => p.waitForSelector('role=option[name="Five-point scale (FIVE)"]', { state: 'attached' })) },
  { name: 'examinations-add', path: '/examinations', signedIn: true, ready: 'text=Unit test 1: Mathematics', then: (p) => p.getByRole('button', { name: 'Add examination' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'entrance-exams', path: '/entrance-exams', signedIn: true, ready: 'text=Class 6 admission test' },
  { name: 'entrance-exams-add', path: '/entrance-exams', signedIn: true, ready: 'text=Class 6 admission test', then: (p) => p.getByRole('button', { name: 'Add entrance exam' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'entrance-exam-mapping', path: '/entrance-exam-mapping?entranceExamId=ee1', signedIn: true, ready: 'text=Class 7' },
  { name: 'entrance-exam-mapping-add', path: '/entrance-exam-mapping?entranceExamId=ee1', signedIn: true, ready: 'text=Class 7', then: (p) => p.getByRole('button', { name: 'Add class mapping' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'entrance-exam-registrations', path: '/entrance-exam-registrations', signedIn: true, ready: 'text=Aarav Sharma' },
  { name: 'entrance-exam-registrations-add', path: '/entrance-exam-registrations', signedIn: true, ready: 'text=Aarav Sharma', then: (p) => p.getByRole('button', { name: 'Register applicants' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'entrance-exam-registrations-pick', path: '/entrance-exam-registrations', signedIn: true, ready: 'text=Aarav Sharma', then: async (p) => { await p.getByRole('button', { name: 'Register applicants' }).click(); await p.getByLabel('Entrance exam *').selectOption('ee1'); await p.waitForSelector('text=Application rejected, cannot be registered'); } },
  { name: 'entrance-exam-mapping-edit', path: '/entrance-exam-mapping?entranceExamId=ee1', signedIn: true, ready: 'text=Class 7', then: (p) => p.getByRole('button', { name: 'Edit Class 6 for Class 6 admission test' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'assignments', path: '/assignments', signedIn: true, asg: 'ready', ready: 'text=ASG-000045' },
  { name: 'assignments-add', path: '/assignments', signedIn: true, asg: 'ready', ready: 'text=ASG-000045', then: async (p) => { await p.getByRole('button', { name: 'Add assignment' }).click(); await p.waitForSelector('role=dialog'); await p.getByLabel('Maximum score').fill('7.555'); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=Use at most 2 decimal places.'); } },
  { name: 'assignments-teacher', path: '/assignments', signedIn: true, asg: 'teacher', ready: 'text=ASG-000045', then: async (p) => { await p.getByRole('button', { name: 'Add assignment' }).click(); await p.waitForSelector('role=dialog'); } },
  { name: 'assignments-empty', path: '/assignments', signedIn: true, asg: 'empty', ready: 'text=No assignments yet' },
  { name: 'assignments-error', path: '/assignments', signedIn: true, asg: 'error', ready: 'text=Try again' },
  { name: 'assignments-denied', path: '/assignments', signedIn: true, asg: 'denied', ready: 'text=Not available' },
  { name: 'assignment-submissions', path: '/assignment-submissions', signedIn: true, asg: 'ready', ready: 'text=Kabir Iyer' },
  { name: 'assignment-submissions-edit', path: '/assignment-submissions', signedIn: true, asg: 'ready', ready: 'text=Kabir Iyer', then: async (p) => { await p.getByRole('button', { name: 'Edit Kabir Iyer, ASG-000045' }).click(); await p.waitForSelector('role=dialog'); } },
  { name: 'assignment-insights', path: '/assignment-insights', signedIn: true, asg: 'ready', ready: 'text=Month by month' },
  { name: 'assignment-insights-table', path: '/assignment-insights', signedIn: true, asg: 'ready', ready: 'text=Month by month', then: async (p) => { await p.getByRole('button', { name: 'Show as a table' }).click(); } },
  { name: 'assignment-insights-teacher', path: '/assignment-insights', signedIn: true, asg: 'teacher', ready: 'text=Month by month' },
  { name: 'assignment-insights-drafts', path: '/assignment-insights', signedIn: true, asg: 'ready', ready: 'text=Month by month', then: (p) => p.getByRole('region', { name: 'By teacher' }).scrollIntoViewIfNeeded() },
  { name: 'assignment-insights-teacher-no-drafts', path: '/assignment-insights', signedIn: true, asg: 'teacher', ready: 'text=Month by month', then: (p) => p.getByRole('region', { name: 'By teacher' }).scrollIntoViewIfNeeded() },
  { name: 'assignment-insights-empty', path: '/assignment-insights', signedIn: true, asg: 'empty', ready: 'text=No assignments to count yet' },
  { name: 'assignment-insights-error', path: '/assignment-insights', signedIn: true, asg: 'error', ready: 'text=Try again' },
  { name: 'assignment-insights-denied', path: '/assignment-insights', signedIn: true, asg: 'denied', ready: 'text=Not available' },
  { name: 'assignments-from-insights', path: '/assignments?counted=true&yearId=y1&teacherId=u2', signedIn: true, asg: 'ready', ready: 'text=ASG-000045' },
  { name: 'assignment-submissions-empty', path: '/assignment-submissions', signedIn: true, asg: 'empty', ready: 'text=No assignment submissions yet' },
  { name: 'my-child', path: '/my-child', signedIn: true, parent: true, ready: 'img[alt="Photo of Kabir Mehta"]' },
  { name: 'my-child-attendance', path: '/my-child/attendance', signedIn: true, parent: true, full: true, ready: 'role=grid' },
  { name: 'my-fees', path: '/my-fees', signedIn: true, parent: true, full: true, ready: 'text=Payments and receipts' },
  { name: 'my-fees-declare', path: '/my-fees', signedIn: true, parent: true, ready: 'text=Payments and receipts', then: (p) => p.getByRole('button', { name: 'I already paid: Term 2 tuition' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'my-today', path: '/', signedIn: true, parent: true, full: true, ready: 'text=Attendance today' },
  { name: 'my-today-student', path: '/', signedIn: true, student: true, sizes: ['phone'], ready: 'text=Attendance today' },
  { name: 'my-leave', path: '/my-child/leave', signedIn: true, parent: true, full: true, ready: 'text=Waiting for the school' },
  { name: 'my-leave-ask', path: '/my-child/leave', signedIn: true, parent: true, ready: 'text=Waiting for the school', then: (p) => p.getByRole('button', { name: 'Ask for leave' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'my-leave-empty', path: '/my-child/leave', signedIn: true, student: true, sizes: ['phone'], ready: 'text=No leave asked for yet.' },
  { name: 'my-profile-student', path: '/my-child', signedIn: true, student: true, sizes: ['phone'], ready: 'img[alt="Photo of Aarav Shah"]' },
  { name: 'my-diary', path: '/my-child/diary', signedIn: true, parent: true, full: true, ready: 'text=Exercise 4.2, questions 1 to 6.' },
  { name: 'my-homework', path: '/my-child/homework', signedIn: true, parent: true, ready: 'text=Essay: a rainy day in my town', then: (p) => p.getByRole('button', { name: 'All', exact: true }).click().then(() => p.waitForSelector('text=Map of the rivers of India')) },
  { name: 'my-homework-submit', path: '/my-child/homework', signedIn: true, parent: true, ready: 'text=Exercise 4.2, fractions', then: (p) => p.getByRole('button', { name: /Exercise 4.2, fractions/ }).click().then(() => p.waitForSelector('text=This work will be marked late')) },
  { name: 'my-homework-scored', path: '/my-child/homework', signedIn: true, parent: true, sizes: ['phone'], ready: 'text=Essay: a rainy day in my town', then: async (p) => { await p.getByRole('button', { name: 'All', exact: true }).click(); await p.getByRole('button', { name: /Map of the rivers/ }).click(); await p.waitForSelector('text=Neat labels.'); } },
  { name: 'staff-home', path: '/', signedIn: true, ready: 'text=Your day' },
  { name: 'my-profile', path: '/my-profile', signedIn: true, full: true, ready: 'text=B.Ed. degree certificate' },
  { name: 'daily-diary-entries', path: '/daily-diary-entries', signedIn: true, ready: 'text=Class 5 A' },
  { name: 'daily-diary-entries-add', path: '/daily-diary-entries', signedIn: true, ready: 'text=Class 5 A', then: (p) => p.getByRole('button', { name: 'Add diary entry' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'certificate-templates', path: '/certificate-templates', signedIn: true, ready: 'text=Bonafide certificate' },
  { name: 'certificate-templates-empty', path: '/certificate-templates', signedIn: true, crt: 'empty', ready: 'text=No certificate templates yet' },
  { name: 'certificate-templates-error', path: '/certificate-templates', signedIn: true, crt: 'error', ready: 'text=could not be loaded' },
  { name: 'certificate-templates-no-module', path: '/certificate-templates', signedIn: true, crt: 'nomodule', ready: 'text=Not available' },
  { name: 'certificate-templates-add', path: '/certificate-templates', signedIn: true, ready: 'text=Bonafide certificate', then: async (p) => { await p.getByRole('button', { name: 'Add certificate template' }).click(); await p.waitForSelector('text=Choose one to insert it'); await p.getByRole('list', { name: 'Placeholders for certificate text' }).scrollIntoViewIfNeeded(); } },
  { name: 'certificate-templates-unknown', path: '/certificate-templates', signedIn: true, ready: 'text=Bonafide certificate', then: async (p) => { await p.getByRole('button', { name: 'Add certificate template' }).click(); await p.getByLabel(/^Code/).fill('STD'); await p.getByLabel(/^Title/).fill('Study certificate'); await p.getByLabel(/^Certificate text/).fill('This is to certify that {{student.nme}} studies here.'); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=Unknown placeholder'); await p.getByText('Unknown placeholder').scrollIntoViewIfNeeded(); } },
  { name: 'print-templates', path: '/print-templates', signedIn: true, ready: 'td:has-text("RCPT")' },
  { name: 'print-templates-add', path: '/print-templates', signedIn: true, ready: 'td:has-text("RCPT")', then: async (p) => { await p.getByRole('button', { name: 'Add print template' }).click(); await p.getByRole('dialog').getByLabel('Document *').selectOption('fee_receipt'); await p.waitForSelector('text=Receipt number'); await p.getByText('Receipt number').scrollIntoViewIfNeeded(); } },
  { name: 'print-templates-default', path: '/print-templates', signedIn: true, ready: 'td:has-text("RCPT")', then: async (p) => { await p.getByRole('button', { name: 'Add print template' }).click(); await p.getByLabel(/^Code/).fill('RCPT2'); await p.getByRole('dialog').getByLabel('Document *').selectOption('fee_receipt'); await p.getByLabel(/^Title/).fill('Fee receipt, two copies'); await p.getByLabel(/Use this template by default/).check(); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=already the default'); await p.getByText('already the default').scrollIntoViewIfNeeded(); } },
  { name: 'report-card-templates', path: '/report-card-templates', signedIn: true, ready: 'text=Term 1 report card' },
  { name: 'report-card-templates-empty', path: '/report-card-templates', signedIn: true, crt: 'empty', ready: 'text=No report card templates yet' },
  { name: 'report-card-templates-edit', path: '/report-card-templates', signedIn: true, ready: 'text=Term 1 report card', then: async (p) => { await p.getByRole('button', { name: 'Edit Term 1 report card' }).click(); await p.waitForSelector('text=Signatures, in print order'); await p.getByRole('button', { name: 'Move Principal up' }).scrollIntoViewIfNeeded(); } },
  { name: 'report-card-templates-copy', path: '/report-card-templates', signedIn: true, ready: 'text=Term 1 report card', then: (p) => p.getByRole('button', { name: 'Copy Term 1 report card' }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'circulars', path: '/circulars', signedIn: true, ready: 'text=Fee reminder for term 2' },
  { name: 'circulars-add', path: '/circulars', signedIn: true, ready: 'text=Fee reminder for term 2', then: async (p) => { await p.getByRole('button', { name: 'Add circular' }).click(); await p.waitForSelector('role=dialog'); await p.getByLabel('Who is this for? *').selectOption('class_sections'); await p.waitForSelector('role=checkbox[name="Class 5 A"]'); } },
  { name: 'circulars-send', path: '/circulars', signedIn: true, ready: 'text=Fee reminder for term 2', then: (p) => p.getByRole('button', { name: 'Send Annual day' }).click().then(() => p.waitForSelector('role=alertdialog')) },
  { name: 'circulars-detail', path: '/circulars', signedIn: true, ready: 'text=Fee reminder for term 2', then: (p) => p.getByRole('button', { name: 'View Fee reminder for term 2' }).click().then(() => p.waitForSelector('text=412 people')) },
  { name: 'circulars-empty', path: '/circulars', signedIn: true, com: 'empty', ready: 'text=No circulars yet' },
  { name: 'circulars-error', path: '/circulars', signedIn: true, com: 'error', ready: 'text=could not be loaded' },
  { name: 'me-circular', path: '/me/circulars/cc2', signedIn: true, ready: 'text=The second term fee is due' },
  { name: 'me-circular-missing', path: '/me/circulars/nope', signedIn: true, ready: 'text=This circular is not available' },
  { name: 'me-circular-error', path: '/me/circulars/cc2', signedIn: true, com: 'error', ready: 'text=Something went wrong' },
  { name: 'circulars-denied', path: '/circulars', signedIn: true, com: 'denied', ready: 'text=Not available' },
  { name: 'instant-messages', path: '/instant-messages', signedIn: true, ready: 'text=Sports kit' },
  { name: 'instant-messages-add', path: '/instant-messages', signedIn: true, ready: 'text=Sports kit', then: (p) => p.getByRole('button', { name: 'Add message' }).click().then(() => p.waitForSelector('role=dialog')) },
  { name: 'me-message', path: '/me/instant-messages/im2', signedIn: true, ready: 'text=Please send the sports kit' },
  { name: 'me-message-missing', path: '/me/instant-messages/nope', signedIn: true, ready: 'text=This message is not available' },
  { name: 'instant-messages-empty', path: '/instant-messages', signedIn: true, com: 'empty', ready: 'text=No instant messages yet' },
  { name: 'instant-messages-error', path: '/instant-messages', signedIn: true, com: 'error', ready: 'text=could not be loaded' },
  { name: 'instant-messages-denied', path: '/instant-messages', signedIn: true, com: 'denied', ready: 'text=Not available' },
  { name: 'albums', path: '/albums', signedIn: true, ready: 'text=Class 5 science fair' },
  { name: 'albums-add', path: '/albums', signedIn: true, ready: 'text=Class 5 science fair', then: async (p) => { await p.getByRole('button', { name: 'Add album' }).click(); await p.waitForSelector('role=dialog'); await p.getByLabel('Who may see it *').selectOption('classes'); await p.waitForSelector('text=Classes this is about'); } },
  { name: 'albums-empty', path: '/albums', signedIn: true, com: 'empty', ready: 'text=No albums yet' },
  { name: 'albums-error', path: '/albums', signedIn: true, com: 'error', ready: 'text=could not be loaded' },
  { name: 'albums-denied', path: '/albums', signedIn: true, com: 'denied', ready: 'text=Not available' },
  { name: 'gallery', path: '/gallery', signedIn: true, ready: 'text=Class 5 science fair' },
  { name: 'gallery-empty', path: '/gallery', signedIn: true, com: 'empty', ready: 'text=No albums to see yet' },
  { name: 'gallery-error', path: '/gallery', signedIn: true, com: 'error', ready: 'text=could not be loaded' },
  { name: 'gallery-denied', path: '/gallery', signedIn: true, com: 'denied', ready: 'text=Not available' },
  { name: 'gallery-album', path: '/gallery/al1', signedIn: true, ready: 'text=6 photos', then: async (p) => { await p.waitForSelector('img[src^="data:image"]'); } },
  { name: 'gallery-off', path: '/gallery', signedIn: true, com: 'off', ready: 'text=Photo gallery is turned off for your school' },
  { name: 'gallery-album-off', path: '/gallery/al1', signedIn: true, com: 'off', ready: 'text=Photo gallery is turned off for your school' },
  { name: 'gallery-settings', path: '/gallery-settings', signedIn: true, ready: 'role=switch' },
  { name: 'gallery-settings-off', path: '/gallery-settings', signedIn: true, com: 'off', ready: 'text=Photo gallery is off' },
  { name: 'gallery-settings-denied', path: '/gallery-settings', signedIn: true, com: 'denied-iam', ready: 'text=Not available' },
  { name: 'gallery-album-empty', path: '/gallery/al1', signedIn: true, com: 'empty', ready: 'text=No photos in this album yet' },
  { name: 'gallery-album-error', path: '/gallery/al1', signedIn: true, com: 'error', ready: 'text=could not be loaded' },
  { name: 'gallery-photo', path: '/gallery/al1', signedIn: true, ready: 'text=6 photos', then: async (p) => { await p.getByRole('button', { name: 'Open Relay race' }).click(); await p.waitForSelector('role=dialog'); await p.waitForSelector('role=dialog >> img'); } },
  { name: 'palette', path: '/', signedIn: true, ready: 'text=Welcome, Asha Verma', then: (p) => p.keyboard.press('Control+k').then(() => p.waitForSelector('role=dialog')) },
];
const sizes = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const report = [];
let serious = 0;
const only = process.env.UI_ONLY ? new RegExp(process.env.UI_ONLY) : null;
for (const s of screens) {
  if (only && !only.test(s.name)) continue;
  for (const size of sizes) {
    if (s.sizes && !s.sizes.includes(size.name)) continue;
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    approvalsEmpty = Boolean(s.empty);
    notifMode = s.notif ?? 'ready';
    parentMode = Boolean(s.parent);
    studentMode = Boolean(s.student);
    insightsMode = s.insights ?? 'ready';
    promoMode = s.promo ?? 'off';
    rolloverMode = s.rollover ?? 'off';
    crtMode = s.crt ?? 'ready';
    transfersMode = s.transfers ?? 'ready';
    identityMode = s.identity ?? 'ready';
    electivesMode = s.electives ?? 'ready';
    conductMode = s.conduct ?? 'ready';
    pausesMode = s.pauses ?? 'ready';
    alumniMode = s.alumni ?? 'ready';
    dutyMode = s.duty ?? 'ready';
    comMode = s.com ?? 'ready';
    transportMode = s.transport ?? 'ready';
    asgMode = s.asg ?? 'off';
    towerMode = s.tower ?? 'ready';
    handoverDenied = Boolean(s.denied);
    approvalsForbidden = Boolean(s.forbidden);
    await mockApi(page, s.signedIn, s.mfa);
    await page.goto(BASE + s.path);
    await page.waitForSelector(s.ready);
    if (s.then) await s.then(page);
    if (s.print) await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(400);
    const file = `${OUT}/${s.name}-${size.name}.png`;
    await page.screenshot({ path: file, fullPage: Boolean(s.full) });
    if (s.a4 && size.name === 'desktop') await page.pdf({ path: `${OUT}/${s.name}.pdf`, preferCSSPageSize: true });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const issues = axe.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
    serious += issues.filter((i) => i.impact === 'serious' || i.impact === 'critical').length;
    report.push({ screen: s.name, size: size.name, file, issues });
    if (process.env.UI_DETAIL) for (const v of axe.violations) for (const n of v.nodes) console.log('  ', v.id, n.html.slice(0, 160), n.any[0]?.message?.slice(0, 160));
    console.log(`${s.name}/${size.name}: ${issues.length ? issues.map((i) => `${i.impact} ${i.id} (${i.nodes})`).join(', ') : 'no accessibility issues'}`);
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${OUT}/axe-report.json`, JSON.stringify(report, null, 2));
console.log(`\n${report.length} screenshots in ${OUT}/. Serious or critical accessibility issues: ${serious}.`);
process.exit(serious > 0 ? 1 : 0);
