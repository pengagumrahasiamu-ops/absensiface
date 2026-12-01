import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import ScheduledModulePage from "@/components/layout/ScheduledModulePage";
import { AuthProvider } from "@/features/auth/authContext";
import LoginPage from "@/features/auth/LoginPage";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import FaceEnrollmentPage from "@/features/face-enrollment/FaceEnrollmentPage";
import MasterDataPage from "@/features/master-data/MasterDataPage";
import NotificationsPage from "@/features/notifications/NotificationsPage";
import PatroliNisnPage from "@/features/patroli-nisn/PatroliNisnPage";
import PiketPage from "@/features/piket/PiketPage";
import ReportsPage from "@/features/reports/ReportsPage";
import SpoofingLogsPage from "@/features/spoofing-logs/SpoofingLogsPage";

export default function App() {
  const rawBase = import.meta.env.BASE_URL || "/";
  const basename = rawBase === "/" ? undefined : rawBase.replace(/\/+$/, "");

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/piket" element={<PiketPage />} />
              <Route path="/patroli-nisn" element={<PatroliNisnPage />} />
              <Route path="/spoofing-logs" element={<SpoofingLogsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/reports" element={<ReportsPage />} />

              {/* Rute khusus Admin */}
              <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                <Route path="/master-data" element={<MasterDataPage />} />
                <Route
                  path="/face-enrollment"
                  element={<FaceEnrollmentPage />}
                />
                <Route
                  path="/settings"
                  element={
                    <ScheduledModulePage
                      title="Pengaturan Sekolah & Retensi UU PDP"
                      ticket="ISSUE-15"
                      description="Pengaturan jam gerbang, grace_period_menit, mode_libur, spoofing_threshold, Sambungan WhatsApp, dan auto-purge akhir semester."
                    />
                  }
                />
              </Route>

              <Route path="/" element={<Navigate to="/piket" replace />} />
              <Route path="*" element={<Navigate to="/piket" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
