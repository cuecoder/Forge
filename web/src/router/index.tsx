import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { AgentsPage } from '@/pages/agents/AgentsPage'
import { AgentChatPage } from '@/pages/agents/AgentChatPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/agents" replace />,
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      {
        path: '/agents',
        element: <AgentsPage />,
        handle: { breadcrumb: 'Agents' },
      },
    ],
  },
  {
    path: '/agent/:agentId',
    element: <AgentChatPage />,
  },
  {
    path: '/agent/:agentId/:conversationId',
    element: <AgentChatPage />,
  },
  {
    element: <AppLayout />,
    children: [
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
