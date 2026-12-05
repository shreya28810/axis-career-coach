import React, { useCallback, useEffect, useState } from 'react';
import { AgentCoachView } from './components/AgentCoachView';
import { AuthScreen } from './components/AuthScreen';
import { CareerDiscoveryView } from './components/CareerDiscoveryView';
import { SetupGuidePanel, ToastMessage } from './components/CommonUI';
import { DashboardView } from './components/DashboardView';
import { MockInterviewView } from './components/MockInterviewView';
import { OnboardingFlow } from './components/OnboardingFlow';
import { RealityCheckView } from './components/RealityCheckView';
import { ResumeStudioView } from './components/ResumeStudioView';
import { RoadmapView } from './components/RoadmapView';
import { SidebarLayout, type WorkspaceView } from './components/SidebarLayout';
import { SkillProofView } from './components/SkillProofView';
import { api, setAuthToken } from './lib/api';
import type { AuthUser, DashboardSummary, SystemStatus } from './types/axis';

export default function App() {
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone?: 'success' | 'info';
  } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'info' = 'success') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const checkSystemStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const status = await api.getSystemStatus();
      setSystemStatus(status);
    } catch {
      setSystemStatus({
        mongodb: {
          configured: false,
          connected: false,
          statusLabel: 'Server Unreachable',
          error: 'Could not reach AXIS backend status endpoint.',
        },
        groq: {
          configured: false,
          model: 'llama-3.3-70b-versatile',
          statusLabel: 'Unknown',
        },
        ready: false,
      });
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    checkSystemStatus();
  }, [checkSystemStatus]);

  const refreshDashboard = useCallback(async () => {
    setLoadingDashboard(true);
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      setUser(data.user);
    } catch {
      // Errors handled gracefully within active views
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    if (user && user.onboardingCompleted) {
      refreshDashboard();
    }
  }, [user?.id, user?.onboardingCompleted, refreshDashboard]);

  function handleSignOut() {
    setAuthToken(null);
    setUser(null);
    setDashboard(null);
    setActiveView('dashboard');
    showToast('Signed out cleanly.', 'info');
  }

  // 1. Unauthenticated screen
  if (!user) {
    return (
      <>
        <AuthScreen
          systemStatus={systemStatus}
          checkingStatus={checkingStatus}
          onRecheckStatus={checkSystemStatus}
          onAuthenticated={(authUser) => {
            setUser(authUser);
            showToast(
              authUser.onboardingCompleted
                ? `Welcome back, ${authUser.profile.fullName || authUser.email}.`
                : 'Account created! Complete your profile to get started.'
            );
          }}
        />
        {toast && (
          <ToastMessage
            message={toast.message}
            tone={toast.tone}
            onClose={() => setToast(null)}
          />
        )}
      </>
    );
  }

  // 2. First-time student onboarding
  if (!user.onboardingCompleted) {
    return (
      <>
        <OnboardingFlow
          user={user}
          mode="onboarding"
          onSaved={(updatedUser, openResumeAfter) => {
            setUser(updatedUser);
            setActiveView(openResumeAfter ? 'resume' : 'dashboard');
            showToast('Student profile saved to MongoDB Atlas.');
          }}
        />
        {toast && (
          <ToastMessage
            message={toast.message}
            tone={toast.tone}
            onClose={() => setToast(null)}
          />
        )}
      </>
    );
  }

  const groqConfigured = Boolean(systemStatus?.groq.configured);

  // 3. Authenticated Workspace
  return (
    <>
      <SidebarLayout
        user={user}
        activeView={activeView}
        onSelectView={(view) => {
          setActiveView(view);
          if (view === 'dashboard') {
            refreshDashboard();
          }
        }}
        onSignOut={handleSignOut}
      >
        <div className="space-y-6">
          <SetupGuidePanel
            status={systemStatus}
            checking={checkingStatus}
            onRecheck={checkSystemStatus}
          />

          {activeView === 'dashboard' && (
            <DashboardView
              summary={dashboard}
              loading={loadingDashboard}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'agent' && (
            <AgentCoachView
              user={user}
              aiConfigured={groqConfigured}
              onAgentCompleted={(updatedUser) => {
                setUser(updatedUser);
                refreshDashboard();
              }}
              onNavigate={setActiveView}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'careers' && (
            <CareerDiscoveryView
              user={user}
              groqConfigured={groqConfigured}
              onRoleSelected={(role, updatedUser) => {
                if (updatedUser) {
                  setUser(updatedUser);
                } else {
                  setUser((prev) =>
                    prev ? { ...prev, selectedRole: role } : prev
                  );
                }
                refreshDashboard();
              }}
              onNavigateToRealityCheck={() => setActiveView('reality-check')}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'reality-check' && (
            <RealityCheckView
              user={user}
              groqConfigured={groqConfigured}
              onRoleUpdated={(role) => {
                setUser((prev) =>
                  prev ? { ...prev, selectedRole: role } : prev
                );
                refreshDashboard();
              }}
              onGoToSkillProof={() => setActiveView('skillproof')}
              onGoToRoadmap={() => setActiveView('roadmap')}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'skillproof' && (
            <SkillProofView
              user={user}
              groqConfigured={groqConfigured}
              onAssessmentCompleted={refreshDashboard}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'roadmap' && (
            <RoadmapView
              user={user}
              groqConfigured={groqConfigured}
              onRoadmapUpdated={refreshDashboard}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'interview' && (
            <MockInterviewView
              user={user}
              groqConfigured={groqConfigured}
              onInterviewUpdated={refreshDashboard}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'resume' && (
            <ResumeStudioView
              groqConfigured={groqConfigured}
              onResumeChanged={refreshDashboard}
              onNotify={(m) => showToast(m)}
            />
          )}

          {activeView === 'profile' && (
            <OnboardingFlow
              user={user}
              mode="edit"
              onSaved={(updatedUser) => {
                setUser(updatedUser);
                refreshDashboard();
                showToast('Profile preferences updated.');
              }}
            />
          )}
        </div>
      </SidebarLayout>

      {toast && (
        <ToastMessage
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}
    </>
  );
}
