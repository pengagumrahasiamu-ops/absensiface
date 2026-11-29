import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import ScheduledModulePage from "@/components/layout/ScheduledModulePage";
import { AuthProvider } from "@/features/auth/authContext";
import LoginPage from "@/features/auth/LoginPage";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import PiketPage from "@/features/piket/PiketPage";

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
              <Route
                path="/patroli-nisn"
                element={
                  <ScheduledModulePage
                    title="Patroli NISN"
                    ticket="ISSUE-09"
                    description="Audit berdampingan foto jepretan kiosk jalur NISN dengan foto referensi siswa serta aksi Tolak / Batalkan."
                  />
                }
              />
              <Route
                path="/spoofing-logs"
                element={
                  <ScheduledModulePage
                    title="Log Insiden Spoofing"
                    ticket="ISSUE-10"
                    description="Tinjauan bukti tangkapan anti-spoofing, skor MiniFASNet, asal perangkat kiosk, dan catatan verifikasi lapangan Guru Piket."
                  />
                }
              />
              <Route
                path="/notifications"
                element={
                  <ScheduledModulePage
                    title="Monitoring Notifikasi WhatsApp"
                    ticket="ISSUE-12"
                    description="Pemantauan status antrean pengiriman WhatsApp Cloud API (Meta) dan tombol kirim ulang pesan gagal."
                  />
                }
              />
              <Route
                path="/reports"
                element={
                  <ScheduledModulePage
                    title="Rekap Akses Gerbang"
                    ticket="ISSUE-13"
                    description="Daftar harian akses gerbang, sorotan siswa sering terlambat/tidak tercatat masuk, serta unduh laporan siap cetak."
                  />
                }
              />

              {/* Rute khusus Admin */}
              <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                <Route
                  path="/master-data"
                  element={
                    <ScheduledModulePage
                      title="Master Data Sekolah"
                      ticket="ISSUE-14"
                      description="Pengelolaan data Siswa, Kelas, Wali Murid, dan akun Guru Piket."
                    />
                  }
                />
                <Route
                  path="/face-enrollment"
                  element={
                    <ScheduledModulePage
                      title="Pendaftaran Wajah & Bulk Upload"
                      ticket="ISSUE-14"
                      description="Pendaftaran wajah satuan dan unggah foto massal sesi potret siswa sekolah ke pgvector."
                    />
                  }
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
