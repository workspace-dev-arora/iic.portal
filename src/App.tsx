import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { FirebaseProvider } from './context/FirebaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { ToastContainer } from './components/ToastContainer';
import { SignInPage } from './pages/SignInPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { ProjectWorkspacePage } from './pages/ProjectWorkspacePage';
import { IPRRequestPage } from './pages/IPRRequestPage';
import { PatentDraftEditorPage } from './pages/PatentDraftEditorPage';
import { ExpertReviewerPage } from './pages/ExpertReviewerPage';
import { ApprovalsQueuePage } from './pages/ApprovalsQueuePage';
import { ConvenerDashboardPage } from './pages/ConvenerDashboardPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { PublicShowcasePage } from './pages/PublicShowcasePage';
import { GovernancePage } from './pages/GovernancePage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { SettingsPage } from './pages/SettingsPage';

const AppRoutes: React.FC = () => {
  const { route } = useApp();

  if (route === 'signin') {
    return <SignInPage />;
  }

  if (route === 'editor') {
    return <PatentDraftEditorPage />;
  }

  if (route === 'showcase') {
    return <PublicShowcasePage />;
  }

  let page: React.ReactNode;
  switch (route) {
    case 'home':
      page = <StudentHomePage />;
      break;
    case 'projects':
      page = <ProjectWorkspacePage isDirectory />;
      break;
    case 'workspace':
      page = <ProjectWorkspacePage />;
      break;
    case 'ipr':
      page = <IPRRequestPage />;
      break;
    case 'review':
      page = <ExpertReviewerPage />;
      break;
    case 'approvals':
      page = <ApprovalsQueuePage />;
      break;
    case 'reports':
      page = <ConvenerDashboardPage />;
      break;
    case 'audit':
      page = <AuditLogPage />;
      break;
    case 'governance':
      page = <GovernancePage />;
      break;
    case 'design-system':
      page = <DesignSystemPage />;
      break;
    case 'settings':
      page = <SettingsPage />;
      break;
    default:
      page = <StudentHomePage />;
      break;
  }

  return <AppShell>{page}</AppShell>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <AppProvider>
          <AppRoutes />
          <ToastContainer />
        </AppProvider>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
