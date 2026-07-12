import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LandingPage } from '@/pages/marketing/LandingPage'
import { DocsLayout } from '@/pages/docs/DocsLayout'
import { DocsPage } from '@/pages/docs/DocsPage'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { ChatLayout } from '@/layouts/ChatLayout'
import { SettingsLayout } from '@/layouts/SettingsLayout'
import {
  RedirectIfAuthed,
  RequireAuth,
  RequireRole,
  RequireSetupIncomplete,
} from '@/router/guards'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { SetupWizardPage } from '@/pages/auth/SetupWizardPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { AgentsPage } from '@/pages/agents/AgentsPage'
import { AgentBuilderPage } from '@/pages/agents/AgentBuilderPage'
import { AgentChatPage } from '@/pages/chat/AgentChatPage'
import { KnowledgePage } from '@/pages/knowledge/KnowledgePage'
import { KnowledgeDetailPage } from '@/pages/knowledge/KnowledgeDetailPage'
import { ToolsPage } from '@/pages/tools/ToolsPage'
import { ToolBuilderPage } from '@/pages/tools/ToolBuilderPage'
import { ConnectorCatalogPage } from '@/pages/tools/ConnectorCatalogPage'
import { ConversationsPage } from '@/pages/conversations/ConversationsPage'
import { ConversationDetailPage } from '@/pages/conversations/ConversationDetailPage'
import { ProfileSettingsPage } from '@/pages/settings/ProfileSettingsPage'
import { TeamSettingsPage } from '@/pages/settings/TeamSettingsPage'
import { ProvidersSettingsPage } from '@/pages/settings/ProvidersSettingsPage'
import { TenantSettingsPage } from '@/pages/settings/TenantSettingsPage'
import { ApiSettingsPage } from '@/pages/settings/ApiSettingsPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const router = createBrowserRouter([
  // Public marketing landing.
  {
    path: '/',
    element: <LandingPage />,
  },

  // Public documentation — GitBook-style viewer over docs/*.md.
  {
    path: '/docs',
    element: <DocsLayout />,
    children: [
      { index: true, element: <Navigate to="/docs/getting-started" replace /> },
      { path: ':slug', element: <DocsPage /> },
    ],
  },

  // Auth pages — signed-in users bounce to the dashboard.
  {
    element: <RedirectIfAuthed />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },

  // First-run setup — only reachable while the instance has no tenant.
  {
    element: <RequireSetupIncomplete />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: '/register', element: <SetupWizardPage /> }],
      },
    ],
  },

  // Authenticated app shell.
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: '/dashboard',
            element: <DashboardPage />,
            handle: { breadcrumb: 'Dashboard' },
          },
          {
            path: '/agents',
            handle: { breadcrumb: 'Agents' },
            children: [
              { index: true, element: <AgentsPage /> },
              {
                path: 'new',
                element: <AgentBuilderPage />,
                handle: { breadcrumb: 'New agent' },
              },
              {
                path: ':agentId/edit',
                element: <AgentBuilderPage />,
                handle: { breadcrumb: 'Edit agent' },
              },
            ],
          },
          {
            path: '/knowledge',
            handle: { breadcrumb: 'Knowledge' },
            children: [
              { index: true, element: <KnowledgePage /> },
              {
                path: ':kbId',
                element: <KnowledgeDetailPage />,
                handle: { breadcrumb: 'Knowledge base' },
              },
            ],
          },
          {
            path: '/tools',
            handle: { breadcrumb: 'Tools' },
            children: [
              { index: true, element: <ToolsPage /> },
              {
                path: 'new',
                element: <ToolBuilderPage />,
                handle: { breadcrumb: 'New tool' },
              },
              {
                path: ':toolId/edit',
                element: <ToolBuilderPage />,
                handle: { breadcrumb: 'Edit tool' },
              },
              {
                path: 'catalog',
                element: <ConnectorCatalogPage />,
                handle: { breadcrumb: 'Catalog' },
              },
            ],
          },
          {
            path: '/conversations',
            handle: { breadcrumb: 'Conversations' },
            children: [
              { index: true, element: <ConversationsPage /> },
              {
                path: ':conversationId',
                element: <ConversationDetailPage />,
                handle: { breadcrumb: 'Conversation' },
              },
            ],
          },
          {
            path: '/settings',
            element: <SettingsLayout />,
            handle: { breadcrumb: 'Settings' },
            children: [
              { index: true, element: <Navigate to="/settings/profile" replace /> },
              {
                path: 'profile',
                element: <ProfileSettingsPage />,
                handle: { breadcrumb: 'Profile' },
              },
              {
                element: <RequireRole perm="team.manage" />,
                children: [
                  {
                    path: 'team',
                    element: <TeamSettingsPage />,
                    handle: { breadcrumb: 'Team' },
                  },
                ],
              },
              {
                element: <RequireRole perm="settings.providers" />,
                children: [
                  {
                    path: 'providers',
                    element: <ProvidersSettingsPage />,
                    handle: { breadcrumb: 'Providers' },
                  },
                  {
                    path: 'api',
                    element: <ApiSettingsPage />,
                    handle: { breadcrumb: 'API' },
                  },
                ],
              },
              {
                element: <RequireRole perm="settings.tenant" />,
                children: [
                  {
                    path: 'tenant',
                    element: <TenantSettingsPage />,
                    handle: { breadcrumb: 'Workspace' },
                  },
                ],
              },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },

      // Chat shell — sidebar only; the chat page owns its top bar.
      {
        element: <ChatLayout />,
        children: [
          { path: '/agent/:agentId', element: <AgentChatPage /> },
          { path: '/agent/:agentId/c/:conversationId', element: <AgentChatPage /> },
        ],
      },
    ],
  },
])
