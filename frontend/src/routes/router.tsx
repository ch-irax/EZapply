import { createBrowserRouter } from "react-router-dom"
import { AppShell } from "@/layouts/AppShell"
import { AuthLayout } from "@/layouts/AuthLayout"
import { LandingPage } from "@/pages/LandingPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignupPage } from "@/pages/auth/AuthPages"
import { AnalyticsPage } from "@/pages/app/AnalyticsPage"
import { ApplicationsPage } from "@/pages/app/ApplicationsPage"
import { ApprovalsPage } from "@/pages/app/ApprovalsPage"
import { DashboardPage } from "@/pages/app/DashboardPage"
import { FollowUpsPage } from "@/pages/app/FollowUpsPage"
import { JobDetailPage } from "@/pages/app/JobDetailPage"
import { JobsPage } from "@/pages/app/JobsPage"
import { MatchPage } from "@/pages/app/MatchPage"
import { OutreachPage } from "@/pages/app/OutreachPage"
import { PeoplePage } from "@/pages/app/PeoplePage"
import { PersonPage } from "@/pages/app/PersonPage"
import { ProfilePage } from "@/pages/app/ProfilePage"
import { ResumePage } from "@/pages/app/ResumePage"
import { SettingsPage } from "@/pages/app/SettingsPage"
import { RedirectIfAuthed, RequireAuth } from "@/routes/guards"
import { paths } from "@/routes/paths"

export const router = createBrowserRouter([
  { path: paths.home, element: <LandingPage /> },
  {
    element: <RedirectIfAuthed />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: paths.login, element: <LoginPage /> },
          { path: paths.signup, element: <SignupPage /> },
          { path: paths.forgot, element: <ForgotPasswordPage /> },
          { path: paths.reset, element: <ResetPasswordPage /> },
        ],
      },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: paths.app, element: <DashboardPage /> },
          { path: paths.profile, element: <ProfilePage /> },
          { path: paths.resume, element: <ResumePage /> },
          { path: paths.jobs, element: <JobsPage /> },
          { path: "/app/jobs/:jobId/match", element: <MatchPage /> },
          { path: "/app/jobs/:jobId", element: <JobDetailPage /> },
          { path: paths.people, element: <PeoplePage /> },
          { path: "/app/people/:personId", element: <PersonPage /> },
          { path: paths.outreach, element: <OutreachPage /> },
          { path: paths.applications, element: <ApplicationsPage /> },
          { path: paths.followUps, element: <FollowUpsPage /> },
          { path: paths.approvals, element: <ApprovalsPage /> },
          { path: paths.analytics, element: <AnalyticsPage /> },
          { path: paths.settings, element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
])
