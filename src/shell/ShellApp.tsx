import { Route, Routes, useLocation } from 'react-router-dom';
import type { Session } from '@shikshit/shared/session';
import { AccessProvider } from './AccessProvider';
import { AppShell } from './AppShell';
import { AuthProvider, useAuth } from './AuthProvider';
import { HomePage, NotAvailablePage, OnboardingPage, ProfilePage, RequirePermission } from './pages';
import { SignInPage } from './SignInPage';
import { AcceptInvitePage } from './AcceptInvitePage';
import { RecoveryCodesDialog } from './mfa';
import { ApprovalsPage } from '../features/approvals/ApprovalsPage';
import { UsersPage } from '../features/iam/UsersPage';
import { RolesPage } from '../features/iam/RolesPage';
import { AssignmentsPage } from '../features/iam/AssignmentsPage';
import { ParentLinksPage } from '../features/iam/ParentLinksPage';
import { AppearancePage } from '../features/iam/AppearancePage';
import { RoomsPage } from '../features/aca/RoomsPage';
import { ResourcePage } from '../features/aca/ResourcePage';
import { discussionsDescriptor } from '../features/adm/discussions';
import { InsightsPage } from '../features/adm/InsightsPage';
import { enquiriesDescriptor } from '../features/adm/enquiries';
import { AdmissionsPage } from '../features/adm/AdmissionsPage';
import { PromotionsPage } from '../features/stu/PromotionsPage';
import { YearRolloverPage } from '../features/ten/YearRolloverPage';
import { enquiriesWithRegister, registrationsDescriptor } from '../features/adm/registrations';
import { TransferCertificatePage } from '../features/stu/TransferCertificatePage';
import { ControlTowerPage } from '../features/onboarding/ControlTowerPage';
import { GoLivePage } from '../features/onboarding/GoLivePage';
import { StudentIdentityPage } from '../features/stu/StudentIdentityPage';
import { TransfersPage } from '../features/stu/TransfersPage';
import { ElectivesPage } from '../features/stu/ElectivesPage';
import { AttendanceInsightsPage } from '../features/att/AttendanceInsightsPage';
import { CaptureAttendancePage } from '../features/att/CaptureAttendancePage';
import { ElectiveChangesPage } from '../features/stu/ElectiveChangesPage';
import { ConductPage } from '../features/stu/ConductPage';
import { PausesPage } from '../features/stu/PausesPage';
import { AlumniPage } from '../features/stu/AlumniPage';
import { addressesDescriptor, enrollmentsDescriptor, guardiansDescriptor, studentGuardiansDescriptor, studentsDescriptor } from '../features/stu/students';
import { chaptersDescriptor, classSectionsDescriptor, subjectClassesDescriptor, textbooksDescriptor } from '../features/aca/mappings';
import { campusesDescriptor, divisionsDescriptor, electivesDescriptor, eventsDescriptor, holidaysDescriptor } from '../features/aca/masters';
import { classesDescriptor, sectionsDescriptor, subjectsDescriptor, termsDescriptor, yearsDescriptor } from '../features/aca/structure';
import { feeCategoriesDescriptor } from '../features/fee/feeCategories';
import { feeTypesDescriptor } from '../features/fee/feeTypes';
import { concessionTypesDescriptor } from '../features/fee/concessionTypes';
import { TransportFeesPage } from '../features/fee/TransportFeesPage';
import { DeclarationsPage, GatewayPage, RegistrationPaymentsPage } from '../features/fee/OnlinePages';
import { FeeSchedulesPage, LateFeeRulesPage, StudentConcessionsPage, StudentFeeElectionsPage } from '../features/fee/FeeLinkedPages';
import { PaymentsPage } from '../features/fee/PaymentsPage';
import { RefundsPage } from '../features/fee/RefundsPage';
import { RegisterPage } from '../features/fee/RegisterPage';
import { FeeInsightsPage } from '../features/fee/FeeInsightsPage';
import { FeeCollectionPage } from '../features/fee/FeeCollectionPage';
import { FeeStructuresPage } from '../features/fee/FeeStructuresPage';
import { studentAbsencesDescriptor } from '../features/att/studentAbsences';
import { assignmentsDescriptor } from '../features/asg/assignments';
import { AssignmentInsightsPage } from '../features/asg/AssignmentInsightsPage';
import { submissionsDescriptor } from '../features/asg/submissions';
import { attendanceRegistersDescriptor } from '../features/att/attendanceRegisters';
import { attendanceStatusesDescriptor } from '../features/att/attendanceStatuses';
import { entityConfigsDescriptor } from '../features/ten/entityConfigs';
import { dutyTypesDescriptor } from '../features/aca/dutyTypes';
import { albumsDescriptor } from '../features/com/albums';
import { GalleryAlbumPage } from '../features/com/GalleryAlbumPage';
import { GalleryPage } from '../features/com/GalleryPage';
import { GallerySettingsPage } from '../features/com/GallerySettingsPage';
import { circularsDescriptor } from '../features/com/circulars';
import { instantMessagesDescriptor } from '../features/com/instantMessages';
import { MyNoticePage } from '../features/com/MyNoticePage';
import { dutyRostersDescriptor } from '../features/aca/dutyRosters';
import { dutyAssignmentsDescriptor } from '../features/aca/dutyAssignments';
import { transportStopsDescriptor } from '../features/trn/transportStops';
import { transportRoutesDescriptor } from '../features/trn/transportRoutes';
import { transportVehiclesDescriptor } from '../features/trn/transportVehicles';
import { routeStopsDescriptor } from '../features/trn/routeStops';
import { routeVehiclesDescriptor } from '../features/trn/routeVehicles';
import { examinationTypesDescriptor, examinationsDescriptor, gradeBandsDescriptor, gradeScalesDescriptor } from '../features/exm/masters';
import { entranceExamMappingDescriptor, entranceExamsDescriptor } from '../features/exm/entrance';
import { entranceRegistrationsDescriptor } from '../features/exm/registrations';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { MyChildProfilePage } from '../features/slf/MyChildProfilePage';
import { MyChildAttendancePage } from '../features/slf/MyChildAttendancePage';
import { MyFeesPage } from '../features/slf/MyFeesPage';
import { MyDiaryPage } from '../features/slf/MyDiaryPage';
import { MyHomeworkPage } from '../features/slf/MyHomeworkPage';
import { MyChildLeavePage } from '../features/slf/MyChildLeavePage';
import { MyProfilePage } from '../features/stf/MyProfilePage';
import { dailyDiaryDescriptor } from '../features/aca/dailyDiary';
import { certificateTemplatesDescriptor } from '../features/crt/certificateTemplates';
import { printTemplatesDescriptor } from '../features/crt/printTemplates';
import { reportCardTemplatesDescriptor } from '../features/crt/reportCardTemplates';

function Gate() {
  const { status } = useAuth();
  const { pathname } = useLocation();
  // Invite and reset links work whether or not someone is signed in on this browser.
  if (pathname === '/accept-invite') return <AcceptInvitePage />;
  if (status === 'unknown') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-fg-muted" role="status">
        Loading…
      </div>
    );
  }
  if (status === 'signedOut') return <SignInPage />;
  return (
    <AccessProvider>
      <RecoveryCodesDialog />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route
            path="onboarding"
            element={
              <RequirePermission path="/onboarding">
                <OnboardingPage />
              </RequirePermission>
            }
          />
          <Route
            path="enquiries"
            element={
              <RequirePermission path="/enquiries">
                <ResourcePage descriptor={enquiriesWithRegister(enquiriesDescriptor)} />
              </RequirePermission>
            }
          />
          <Route
            path="registrations"
            element={
              <RequirePermission path="/registrations">
                <ResourcePage descriptor={registrationsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="admission-insights"
            element={
              <RequirePermission path="/admission-insights">
                <InsightsPage />
              </RequirePermission>
            }
          />
          <Route
            path="admissions"
            element={
              <RequirePermission path="/admissions">
                <AdmissionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="year-rollover"
            element={
              <RequirePermission path="/year-rollover">
                <YearRolloverPage />
              </RequirePermission>
            }
          />
          <Route
            path="promotions"
            element={
              <RequirePermission path="/promotions">
                <PromotionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="enquiry-discussions"
            element={
              <RequirePermission path="/enquiry-discussions">
                <ResourcePage descriptor={discussionsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="rooms"
            element={
              <RequirePermission path="/rooms">
                <RoomsPage />
              </RequirePermission>
            }
          />
          <Route
            path="academic-years"
            element={
              <RequirePermission path="/academic-years">
                <ResourcePage descriptor={yearsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="academic-terms"
            element={
              <RequirePermission path="/academic-terms">
                <ResourcePage descriptor={termsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="classes"
            element={
              <RequirePermission path="/classes">
                <ResourcePage descriptor={classesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="sections"
            element={
              <RequirePermission path="/sections">
                <ResourcePage descriptor={sectionsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="subjects"
            element={
              <RequirePermission path="/subjects">
                <ResourcePage descriptor={subjectsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="school-divisions"
            element={
              <RequirePermission path="/school-divisions">
                <ResourcePage descriptor={divisionsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="campuses"
            element={
              <RequirePermission path="/campuses">
                <ResourcePage descriptor={campusesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="holidays"
            element={
              <RequirePermission path="/holidays">
                <ResourcePage descriptor={holidaysDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="calendar-events"
            element={
              <RequirePermission path="/calendar-events">
                <ResourcePage descriptor={eventsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="elective-groups"
            element={
              <RequirePermission path="/elective-groups">
                <ResourcePage descriptor={electivesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="class-section-mappings"
            element={
              <RequirePermission path="/class-section-mappings">
                <ResourcePage descriptor={classSectionsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="subject-class-mappings"
            element={
              <RequirePermission path="/subject-class-mappings">
                <ResourcePage descriptor={subjectClassesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="textbooks"
            element={
              <RequirePermission path="/textbooks">
                <ResourcePage descriptor={textbooksDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="textbook-chapters"
            element={
              <RequirePermission path="/textbook-chapters">
                <ResourcePage descriptor={chaptersDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="students"
            element={
              <RequirePermission path="/students">
                <ResourcePage descriptor={studentsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="student-enrollments"
            element={
              <RequirePermission path="/student-enrollments">
                <ResourcePage descriptor={enrollmentsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="guardians"
            element={
              <RequirePermission path="/guardians">
                <ResourcePage descriptor={guardiansDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="student-guardians"
            element={
              <RequirePermission path="/student-guardians">
                <ResourcePage descriptor={studentGuardiansDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="student-addresses"
            element={
              <RequirePermission path="/student-addresses">
                <ResourcePage descriptor={addressesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="go-live"
            element={
              <RequirePermission path="/go-live">
                <GoLivePage />
              </RequirePermission>
            }
          />
          <Route
            path="control-tower"
            element={
              <RequirePermission path="/control-tower">
                <ControlTowerPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-identity"
            element={
              <RequirePermission path="/student-identity">
                <StudentIdentityPage />
              </RequirePermission>
            }
          />
          <Route
            path="attendance-insights"
            element={
              <RequirePermission path="/attendance-insights">
                <AttendanceInsightsPage />
              </RequirePermission>
            }
          />
          <Route
            path="capture-attendance"
            element={
              <RequirePermission path="/capture-attendance">
                <CaptureAttendancePage />
              </RequirePermission>
            }
          />
          <Route
            path="student-electives"
            element={
              <RequirePermission path="/student-electives">
                <ElectivesPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-elective-changes"
            element={
              <RequirePermission path="/student-elective-changes">
                <ElectiveChangesPage />
              </RequirePermission>
            }
          />
          <Route
            path="transfers"
            element={
              <RequirePermission path="/transfers">
                <TransfersPage />
              </RequirePermission>
            }
          />
          <Route
            path="transfers/:transferId/certificate"
            element={
              <RequirePermission path="/transfers">
                <TransferCertificatePage />
              </RequirePermission>
            }
          />
          <Route
            path="student-conduct"
            element={
              <RequirePermission path="/student-conduct">
                <ConductPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-pauses"
            element={
              <RequirePermission path="/student-pauses">
                <PausesPage />
              </RequirePermission>
            }
          />
          <Route
            path="alumni"
            element={
              <RequirePermission path="/alumni">
                <AlumniPage />
              </RequirePermission>
            }
          />
          <Route
            path="users"
            element={
              <RequirePermission path="/users">
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="roles"
            element={
              <RequirePermission path="/roles">
                <RolesPage />
              </RequirePermission>
            }
          />
          <Route
            path="class-assignments"
            element={
              <RequirePermission path="/class-assignments">
                <AssignmentsPage />
              </RequirePermission>
            }
          />
          <Route
            path="parent-accounts"
            element={
              <RequirePermission path="/parent-accounts">
                <ParentLinksPage />
              </RequirePermission>
            }
          />
          <Route
            path="appearance"
            element={
              <RequirePermission path="/appearance">
                <AppearancePage />
              </RequirePermission>
            }
          />
          <Route path="approvals" element={<ApprovalsPage />} />
          {/* Photo gallery switch (COM-01): not in the server menu; opened from Appearance. The page checks iam.institute_settings.view. */}
          <Route path="gallery-settings" element={<GallerySettingsPage />} />
          {/* A circular sent to the signed-in person (notification links for parents and students): not in the server menu. */}
          <Route path="me/circulars/:id" element={<MyNoticePage kind="circulars" />} />
          {/* An instant message sent to the signed-in person: same as above. */}
          <Route path="me/instant-messages/:id" element={<MyNoticePage kind="instant-messages" />} />
          {/* The signed-in user's own notifications: no permission, not in the server menu (opened from the bell). */}
          <Route path="notifications" element={<NotificationsPage />} />
          {/* Parent screens: not in the server menu; each page shows "not available" to an account with no linked child. */}
          <Route path="my-child" element={<MyChildProfilePage />} />
          <Route path="my-child/attendance" element={<MyChildAttendancePage />} />
          <Route path="my-child/leave" element={<MyChildLeavePage />} />
          <Route path="my-fees" element={<MyFeesPage />} />
          <Route path="my-child/diary" element={<MyDiaryPage />} />
          <Route path="my-child/homework" element={<MyHomeworkPage />} />
          {/* STF-02: not in the server menu; opened from the name in the sidebar. The page checks stf.my_profile.view. */}
          <Route path="my-profile" element={<MyProfilePage />} />
          <Route
            path="fee-categories"
            element={
              <RequirePermission path="/fee-categories">
                <ResourcePage descriptor={feeCategoriesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="fee-types"
            element={
              <RequirePermission path="/fee-types">
                <ResourcePage descriptor={feeTypesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="fee-collection"
            element={
              <RequirePermission path="/fee-collection">
                <FeeCollectionPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-concessions"
            element={
              <RequirePermission path="/student-concessions">
                <StudentConcessionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-fee-elections"
            element={
              <RequirePermission path="/student-fee-elections">
                <StudentFeeElectionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="payments"
            element={
              <RequirePermission path="/payments">
                <PaymentsPage />
              </RequirePermission>
            }
          />
          <Route
            path="payment-refunds"
            element={
              <RequirePermission path="/payment-refunds">
                <RefundsPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-fee-collection-registers"
            element={
              <RequirePermission path="/student-fee-collection-registers">
                <RegisterPage />
              </RequirePermission>
            }
          />
          <Route
            path="fee-insights"
            element={
              <RequirePermission path="/fee-insights">
                <FeeInsightsPage />
              </RequirePermission>
            }
          />
          <Route
            path="fee-structures"
            element={
              <RequirePermission path="/fee-structures">
                <FeeStructuresPage />
              </RequirePermission>
            }
          />
          <Route
            path="fee-schedules"
            element={
              <RequirePermission path="/fee-schedules">
                <FeeSchedulesPage />
              </RequirePermission>
            }
          />
          <Route
            path="late-fee-rules"
            element={
              <RequirePermission path="/late-fee-rules">
                <LateFeeRulesPage />
              </RequirePermission>
            }
          />
          <Route
            path="concession-types"
            element={
              <RequirePermission path="/concession-types">
                <ResourcePage descriptor={concessionTypesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-fees"
            element={
              <RequirePermission path="/transport-fees">
                <TransportFeesPage />
              </RequirePermission>
            }
          />
          <Route
            path="registration-payments"
            element={
              <RequirePermission path="/registration-payments">
                <RegistrationPaymentsPage />
              </RequirePermission>
            }
          />
          <Route
            path="payment-declarations"
            element={
              <RequirePermission path="/payment-declarations">
                <DeclarationsPage />
              </RequirePermission>
            }
          />
          <Route
            path="payment-gateway-status"
            element={
              <RequirePermission path="/payment-gateway-status">
                <GatewayPage />
              </RequirePermission>
            }
          />
          <Route
            path="student-absences"
            element={
              <RequirePermission path="/student-absences">
                <ResourcePage descriptor={studentAbsencesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="attendance-registers"
            element={
              <RequirePermission path="/attendance-registers">
                <ResourcePage descriptor={attendanceRegistersDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="attendance-statuses"
            element={
              <RequirePermission path="/attendance-statuses">
                <ResourcePage descriptor={attendanceStatusesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="entity-configs"
            element={
              <RequirePermission path="/entity-configs">
                <ResourcePage descriptor={entityConfigsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="circulars"
            element={
              <RequirePermission path="/circulars">
                <ResourcePage descriptor={circularsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="instant-messages"
            element={
              <RequirePermission path="/instant-messages">
                <ResourcePage descriptor={instantMessagesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="albums"
            element={
              <RequirePermission path="/albums">
                <ResourcePage descriptor={albumsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="gallery"
            element={
              <RequirePermission path="/gallery">
                <GalleryPage />
              </RequirePermission>
            }
          />
          <Route
            path="gallery/:albumId"
            element={
              <RequirePermission path="/gallery">
                <GalleryAlbumPage />
              </RequirePermission>
            }
          />
          <Route
            path="duty-types"
            element={
              <RequirePermission path="/duty-types">
                <ResourcePage descriptor={dutyTypesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="duty-rosters"
            element={
              <RequirePermission path="/duty-rosters">
                <ResourcePage descriptor={dutyRostersDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="duty-assignments"
            element={
              <RequirePermission path="/duty-assignments">
                <ResourcePage descriptor={dutyAssignmentsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="assignments"
            element={
              <RequirePermission path="/assignments">
                <ResourcePage descriptor={assignmentsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="certificate-templates"
            element={
              <RequirePermission path="/certificate-templates">
                <ResourcePage descriptor={certificateTemplatesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="assignment-insights"
            element={
              <RequirePermission path="/assignment-insights">
                <AssignmentInsightsPage />
              </RequirePermission>
            }
          />
          <Route
            path="assignment-submissions"
            element={
              <RequirePermission path="/assignment-submissions">
                <ResourcePage descriptor={submissionsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="daily-diary-entries"
            element={
              <RequirePermission path="/daily-diary-entries">
                <ResourcePage descriptor={dailyDiaryDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="print-templates"
            element={
              <RequirePermission path="/print-templates">
                <ResourcePage descriptor={printTemplatesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="report-card-templates"
            element={
              <RequirePermission path="/report-card-templates">
                <ResourcePage descriptor={reportCardTemplatesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="examination-types"
            element={
              <RequirePermission path="/examination-types">
                <ResourcePage descriptor={examinationTypesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="grade-scales"
            element={
              <RequirePermission path="/grade-scales">
                <ResourcePage descriptor={gradeScalesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="grade-scales/bands"
            element={
              <RequirePermission path="/grade-scales">
                <ResourcePage descriptor={gradeBandsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="examinations"
            element={
              <RequirePermission path="/examinations">
                <ResourcePage descriptor={examinationsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="entrance-exams"
            element={
              <RequirePermission path="/entrance-exams">
                <ResourcePage descriptor={entranceExamsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="entrance-exam-mapping"
            element={
              <RequirePermission path="/entrance-exam-mapping">
                <ResourcePage descriptor={entranceExamMappingDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="entrance-exam-registrations"
            element={
              <RequirePermission path="/entrance-exam-registrations">
                <ResourcePage descriptor={entranceRegistrationsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-stops"
            element={
              <RequirePermission path="/transport-stops">
                <ResourcePage descriptor={transportStopsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-routes"
            element={
              <RequirePermission path="/transport-routes">
                <ResourcePage descriptor={transportRoutesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-vehicles"
            element={
              <RequirePermission path="/transport-vehicles">
                <ResourcePage descriptor={transportVehiclesDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-route-stop-mappings"
            element={
              <RequirePermission path="/transport-route-stop-mappings">
                <ResourcePage descriptor={routeStopsDescriptor} />
              </RequirePermission>
            }
          />
          <Route
            path="transport-route-vehicle-mappings"
            element={
              <RequirePermission path="/transport-route-vehicle-mappings">
                <ResourcePage descriptor={routeVehiclesDescriptor} />
              </RequirePermission>
            }
          />
          <Route path="*" element={<NotAvailablePage />} />
        </Route>
      </Routes>
    </AccessProvider>
  );
}

/** Mount inside a router. `session` is injectable so tests can run the whole app against a fake server. */
export function ShellApp({ session }: { session: Session }) {
  return (
    <AuthProvider session={session}>
      <Gate />
    </AuthProvider>
  );
}
