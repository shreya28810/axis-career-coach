import {
  BookOpen,
  Bot,
  ClipboardCheck,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Scale,
  UserCog,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type { AuthUser } from '../types/axis';
import { AxisLogo } from './AxisLogo';

export type WorkspaceView =
  | 'dashboard'
  | 'agent'
  | 'careers'
  | 'reality-check'
  | 'skillproof'
  | 'roadmap'
  | 'interview'
  | 'resume'
  | 'profile';

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agent', label: 'Coach Agent', icon: Bot },
  { id: 'careers', label: 'Career Discovery', icon: Compass },
  { id: 'reality-check', label: 'Reality Check', icon: Scale },
  { id: 'skillproof', label: 'SkillProof', icon: ClipboardCheck },
  { id: 'roadmap', label: 'Learning Roadmap', icon: BookOpen },
  { id: 'interview', label: 'Mock Interview', icon: MessageSquare },
  { id: 'resume', label: 'Resume Studio', icon: FileText },
  { id: 'profile', label: 'Student Profile', icon: UserCog },
];

const VIEW_TITLES: Record<WorkspaceView, string> = {
  dashboard: 'Dashboard',
  agent: 'AXIS Coach Agent',
  careers: 'AI Career Discovery',
  'reality-check': 'Career Reality Check',
  skillproof: 'SkillProof Assessments',
  roadmap: 'Personalized Learning Roadmap',
  interview: 'AI Mock Interview',
  resume: 'Optional Resume Studio',
  profile: 'Student Profile',
};

interface SidebarLayoutProps {
  user: AuthUser;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function SidebarLayout({
  user,
  activeView,
  onSelectView,
  onSignOut,
  children,
}: SidebarLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B192C] text-slate-200">
      <div>
        <div className="border-b border-white/10 px-6 py-5">
          <AxisLogo variant="light" showTagline size="sm" />
        </div>

        <nav className="mt-4 space-y-1 px-3" aria-label="Primary Workspace">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="px-2 pb-3">
          <p className="truncate text-sm font-semibold text-white">
            {user.profile.fullName || user.email}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {user.category === 'beginner' ? 'Beginner' : 'Placement Aspirant'}
            {user.profile.academicYear ? ` · ${user.profile.academicYear}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Deep Navy Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Light Workspace */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">AXIS</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-display font-semibold text-[#0B192C]">
                {VIEW_TITLES[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-slate-500">Target Role</p>
              <p className="max-w-[220px] truncate text-sm font-semibold text-[#0B192C]">
                {user.selectedRole || 'Not selected yet'}
              </p>
            </div>
            {activeView !== 'skillproof' && (
              <button
                type="button"
                onClick={() => onSelectView('skillproof')}
                className="rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#132540] whitespace-nowrap shrink-0"
              >
                Take SkillProof
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
