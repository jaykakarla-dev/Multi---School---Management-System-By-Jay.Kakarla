import { DeveloperCredit } from './components/DeveloperCredit';
import { workspaceBase } from './lib/workspaceEntrance';
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { readAccents, workspacePalette } from './lib/appearance';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SmoothScrollManager } from './components/SmoothScrollManager';
const ErpLayout = React.lazy(() => import('./layouts/ErpLayout').then(m => ({ default: m.ErpLayout })));
const LandingShowcasePage = React.lazy(() => import('./pages/LandingShowcasePage').then(m => ({ default: m.LandingShowcasePage })));
const SchoolLoginDirectory = React.lazy(()=>import('./pages/LoginPage').then(m=>({default:m.SchoolLoginDirectory})));
const LoginPage = React.lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const SchoolSiteLayout = React.lazy(() => import('./pages/school/SchoolSiteLayout').then(m => ({ default: m.SchoolSiteLayout })));
const SchoolHomePage = React.lazy(() => import('./pages/school/SchoolHomePage').then(m => ({ default: m.SchoolHomePage })));
const SchoolAboutPage = React.lazy(() => import('./pages/school/SchoolAboutPage').then(m => ({ default: m.SchoolAboutPage })));
const SchoolClassesPage = React.lazy(() => import('./pages/school/SchoolClassesPage').then(m => ({ default: m.SchoolClassesPage })));
const SchoolClassDetailPage = React.lazy(() => import('./pages/school/SchoolClassDetailPage').then(m => ({ default: m.SchoolClassDetailPage })));
const SchoolTeachersPage = React.lazy(() => import('./pages/school/SchoolTeachersPage').then(m => ({ default: m.SchoolTeachersPage })));
const SaasAdminPage = React.lazy(() => import('./pages/admin/SaasAdminPage'));
const SchoolGalleryPage = React.lazy(() => import('./pages/school/SchoolGalleryPage').then(m => ({ default: m.SchoolGalleryPage })));
const SchoolFeesPage = React.lazy(() => import('./pages/school/SchoolFeesPage').then(m => ({ default: m.SchoolFeesPage })));
const SchoolAdmissionsPage = React.lazy(() => import('./pages/school/SchoolAdmissionsPage').then(m => ({ default: m.SchoolAdmissionsPage })));
const SchoolNewsPage = React.lazy(() => import('./pages/school/SchoolNewsPage').then(m => ({ default: m.SchoolNewsPage })));
const SchoolNewsDetailPage = React.lazy(() => import('./pages/school/SchoolNewsDetailPage').then(m => ({ default: m.SchoolNewsDetailPage })));
const SchoolContactPage = React.lazy(() => import('./pages/school/SchoolContactPage').then(m => ({ default: m.SchoolContactPage })));

const DashboardOverviewPage = React.lazy(() => import('./pages/admin/DashboardOverviewPage').then(m => ({ default: m.DashboardOverviewPage })));
const DevicesConfigPage = React.lazy(() => import('./pages/admin/DevicesConfigPage').then(m => ({ default: m.DevicesConfigPage })));
const RolesPermissionsPage = React.lazy(() => import('./pages/admin/RolesPermissionsPage').then(m => ({ default: m.RolesPermissionsPage })));
const SchoolsManagementPage = React.lazy(() => import('./pages/admin/SchoolsManagementPage').then(m => ({ default: m.SchoolsManagementPage })));
const SchoolDetailPage = React.lazy(() => import('./pages/admin/SchoolDetailPage').then(m => ({ default: m.SchoolDetailPage })));
const SecurityBackupsPage = React.lazy(() => import('./pages/admin/SecurityBackupsPage').then(m => ({ default: m.SecurityBackupsPage })));
const LicenseKeysVaultPage = React.lazy(() => import('./pages/admin/LicenseKeysVaultPage').then(m => ({ default: m.LicenseKeysVaultPage })));
const InstallWizardPage = React.lazy(() => import('./pages/install/InstallWizardPage').then(m => ({ default: m.InstallWizardPage })));
const SmtpSettingsPage = React.lazy(() => import('./pages/admin/SmtpSettingsPage').then(m => ({ default: m.SmtpSettingsPage })));
const UsersAccessPage = React.lazy(() => import('./pages/admin/UsersAccessPage').then(m => ({ default: m.UsersAccessPage })));
const UserDetailPage = React.lazy(() => import('./pages/admin/UserDetailPage').then(m => ({ default: m.UserDetailPage })));
const WorkspacesManagerPage = React.lazy(() => import('./pages/admin/WorkspacesManagerPage').then(m => ({ default: m.WorkspacesManagerPage })));
const WebsitesCmsPage = React.lazy(() => import('./pages/admin/WebsitesCmsPage').then(m => ({ default: m.WebsitesCmsPage })));
const WebsiteDetailPage = React.lazy(() => import('./pages/admin/WebsiteDetailPage').then(m => ({ default: m.WebsiteDetailPage })));
const WebsitesDirectoryPage = React.lazy(() => import('./pages/websites/WebsitesDirectoryPage').then(m => ({ default: m.WebsitesDirectoryPage })));
const DynamicWebsiteRenderer = React.lazy(() => import('./pages/websites/DynamicWebsiteRenderer').then(m => ({ default: m.DynamicWebsiteRenderer })));
const AiAssistantPage = React.lazy(() => import('./pages/erp/AiAssistantPage').then(m => ({ default: m.AiAssistantPage })));
const AttendanceBiometricPage = React.lazy(() => import('./pages/erp/AttendanceBiometricPage').then(m => ({ default: m.AttendanceBiometricPage })));
const CommunicationHubPage = React.lazy(() => import('./pages/erp/CommunicationHubPage').then(m => ({ default: m.CommunicationHubPage })));
const ExamsCertificatesPage = React.lazy(() => import('./pages/erp/ExamsCertificatesPage').then(m => ({ default: m.ExamsCertificatesPage })));
const ExamDetailPage = React.lazy(() => import('./pages/erp/ExamDetailPage').then(m => ({ default: m.ExamDetailPage })));
const FeesPaymentsPage = React.lazy(() => import('./pages/erp/FeesPaymentsPage').then(m => ({ default: m.FeesPaymentsPage })));
const HrPayrollPage = React.lazy(() => import('./pages/erp/HrPayrollPage').then(m => ({ default: m.HrPayrollPage })));
const LmsClassesPage = React.lazy(() => import('./pages/erp/LmsClassesPage').then(m => ({ default: m.LmsClassesPage })));
const OperationsPage = React.lazy(() => import('./pages/erp/OperationsPage').then(m => ({ default: m.OperationsPage })));
const ReportsAnalyticsPage = React.lazy(() => import('./pages/erp/ReportsAnalyticsPage').then(m => ({ default: m.ReportsAnalyticsPage })));
const ReportDetailPage = React.lazy(() => import('./pages/erp/ReportDetailPage').then(m => ({ default: m.ReportDetailPage })));
const StudentsAdmissionsPage = React.lazy(() => import('./pages/erp/StudentsAdmissionsPage').then(m => ({ default: m.StudentsAdmissionsPage })));
const StudentDetailPage = React.lazy(() => import('./pages/erp/StudentDetailPage').then(m => ({ default: m.StudentDetailPage })));
const StudentLeaveDetailPage = React.lazy(() => import('./pages/erp/StudentLeaveDetailPage').then(m => ({ default: m.StudentLeaveDetailPage })));
const KidsParentPortalPage = React.lazy(() => import('./pages/erp/KidsParentPortalPage').then(m => ({ default: m.KidsParentPortalPage })));
const InvoiceDetailPage = React.lazy(() => import('./pages/erp/InvoiceDetailPage').then(m => ({ default: m.InvoiceDetailPage })));
const TransportGpsPage = React.lazy(() => import('./pages/erp/TransportGpsPage').then(m => ({ default: m.TransportGpsPage })));
const TransportRouteDetailPage = React.lazy(() => import('./pages/erp/TransportRouteDetailPage').then(m => ({ default: m.TransportRouteDetailPage })));

import { DownloadDirectory } from './components/AppDownloads';
const SettingsPage = React.lazy(() => import('./pages/admin/SettingsPage').then(m => ({ default: m.SettingsPage })));

function EntryTheme({ children }: { children: React.ReactNode }) {
  const dark = localStorage.getItem('ms_erp_theme') === 'dark';
  const accent = readAccents()[dark ? 'dark' : 'light'];
  return <div className="erp-entry" data-theme={dark ? 'dark' : 'light'} style={workspacePalette(accent, dark)}>{children}</div>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, sessionError, refreshUser } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
        Loading workspace session...
      </div>
    );
  }
  if (sessionError) return (
    <main className="grid min-h-screen place-content-center gap-4 px-5 text-center">
      <h1 className="text-xl font-bold">Unable to connect to your workspace</h1>
      <p className="text-sm text-slate-600">Check that the local ERP service is running, then retry.</p>
      <button className="mx-auto rounded-xl bg-teal-800 px-5 py-3 text-white" onClick={() => void refreshUser()}>Retry connection</button>
    </main>
  );
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
  const prefix = workspaceBase(user);
  const path = location.pathname.replace(/^\/(app|panel)(?=\/|$)/, prefix);
  if (path !== location.pathname) return <Navigate to={path + location.search + location.hash} replace />;
  return <>{children}</>;
}

function PublicCredit() {
  const {pathname} = useLocation();
  return ['app', 'panel'].includes(pathname.split('/')[1]) ? null : <DeveloperCredit />;
}

export function App() {
  return (
    <BrowserRouter>
      <SmoothScrollManager />
      <AuthProvider>
        <React.Suspense fallback={<p role="status" className="p-6 text-sm text-slate-600">Loading page…</p>}>
        <Routes>
          <Route path="/login" element={<EntryTheme><LoginPage /></EntryTheme>} />
          <Route path="/install" element={<EntryTheme><InstallWizardPage /></EntryTheme>} />
          <Route path="/install/:step" element={<EntryTheme><InstallWizardPage /></EntryTheme>} />
          <Route path="/" element={<LandingShowcasePage />} />
          <Route path="/schools/:schoolSlug/login" element={<EntryTheme><SchoolLoginDirectory/></EntryTheme>}/>
          <Route path="/schools/:schoolSlug/downloads" element={<DownloadDirectory/>}/>
          <Route path="/downloads" element={<DownloadDirectory/>}/>
          <Route path="/websites" element={<WebsitesDirectoryPage />} />
          <Route path="/sites/:slug" element={<DynamicWebsiteRenderer />} />
          <Route path="/sites/:slug/:pageSlug" element={<DynamicWebsiteRenderer />} />

          <Route path="/demo-school" element={<SchoolSiteLayout />}>
            <Route index element={<SchoolHomePage />} />
            <Route path="about" element={<SchoolAboutPage />} />
            <Route path="classes" element={<SchoolClassesPage />} />
            <Route path="classes/:slug" element={<SchoolClassDetailPage />} />
            <Route path="downloads" element={<DownloadDirectory mode="demo"/>}/>
            <Route path="login" element={<LoginPage/>}/>
            <Route path="teachers/:teacherId" element={<SchoolTeachersPage/>}/>
            <Route path="teachers" element={<SchoolTeachersPage />} />
            <Route path="gallery" element={<SchoolGalleryPage />} />
            <Route path="fees" element={<SchoolFeesPage />} />
            <Route path="admissions" element={<SchoolAdmissionsPage />} />
            <Route path="news" element={<SchoolNewsPage />} />
            <Route path="news/:id" element={<SchoolNewsDetailPage />} />
            <Route path="contact" element={<SchoolContactPage />} />
          </Route>

          {['/app', '/panel'].map(base => <Route key={base}
            path={base}
            element={
              <ProtectedRoute>
                <ErpLayout />
              </ProtectedRoute>
            }
          >
            <Route path="install/:step?" element={<InstallWizardPage />} />
            <Route path="downloads" element={<DownloadDirectory mode="erp"/>}/>
            <Route path="settings" element={<SettingsPage />} />
            <Route path="dashboard" element={<DashboardOverviewPage />} />
            <Route path="saas" element={<SaasAdminPage/>} />
            <Route path="schools" element={<SchoolsManagementPage />} />
            <Route path="schools/:id" element={<SchoolDetailPage />} />
            <Route path="websites" element={<WebsitesCmsPage />} />
            <Route path="websites/:id" element={<WebsiteDetailPage />} />
            <Route path="workspaces" element={<WorkspacesManagerPage />} />
            <Route path="roles/new" element={<RolesPermissionsPage />} />
            <Route path="roles" element={<RolesPermissionsPage />} />
            <Route path="users" element={<UsersAccessPage />} />
            <Route path="users/:id" element={<UserDetailPage />} />
            <Route path="smtp" element={<SmtpSettingsPage />} />
            <Route path="devices" element={<DevicesConfigPage />} />
            <Route path="licenses" element={<LicenseKeysVaultPage />} />
            <Route path="security" element={<SecurityBackupsPage />} />
            <Route path="students" element={<StudentsAdmissionsPage />} />
            <Route path="students/:id" element={<StudentDetailPage />} />
            <Route path="student-leaves/:id" element={<StudentLeaveDetailPage />} />
            <Route path="kids-portal" element={<KidsParentPortalPage />} />
            <Route path="fees" element={<FeesPaymentsPage />} />
            <Route path="invoices/:id" element={<InvoiceDetailPage />} />
            <Route path="exams" element={<ExamsCertificatesPage />} />
            <Route path="exams/:id" element={<ExamDetailPage />} />
            <Route path="communication" element={<CommunicationHubPage />} />
            <Route path="attendance" element={<AttendanceBiometricPage />} />
            <Route path="transport" element={<TransportGpsPage />} />
            <Route path="transport/:id" element={<TransportRouteDetailPage />} />
            <Route path="hr" element={<HrPayrollPage />} />
            <Route path="operations" element={<OperationsPage />} />
            <Route path="lms" element={<LmsClassesPage />} />
            <Route path="reports" element={<ReportsAnalyticsPage />} />
            <Route path="reports/:id" element={<ReportDetailPage />} />
            <Route path="ai" element={<AiAssistantPage />} />
          </Route>)}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        </React.Suspense>
        <PublicCredit/>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
