import {
  BellRing,
  Camera,
  ClipboardCheck,
  Database,
  FileBarChart2,
  LogOut,
  Menu,
  ScanFace,
  Settings,
  ShieldAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/authContext";
import type { UserRole } from "@/features/auth/types";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: ReadonlyArray<UserRole>;
}

const OPERATIONAL_NAV: ReadonlyArray<NavItem> = [
  {
    to: "/piket",
    label: "Verifikasi Piket",
    icon: ClipboardCheck,
    roles: ["admin", "guru_piket"],
  },
  {
    to: "/patroli-nisn",
    label: "Patroli NISN",
    icon: Camera,
    roles: ["admin", "guru_piket"],
  },
  {
    to: "/spoofing-logs",
    label: "Log Spoofing",
    icon: ShieldAlert,
    roles: ["admin", "guru_piket"],
  },
  {
    to: "/notifications",
    label: "Notifikasi WA",
    icon: BellRing,
    roles: ["admin", "guru_piket"],
  },
  {
    to: "/reports",
    label: "Rekap Akses Gerbang",
    icon: FileBarChart2,
    roles: ["admin", "guru_piket"],
  },
];

const ADMIN_NAV: ReadonlyArray<NavItem> = [
  {
    to: "/master-data",
    label: "Master Data",
    icon: Database,
    roles: ["admin"],
  },
  {
    to: "/face-enrollment",
    label: "Pendaftaran Wajah",
    icon: ScanFace,
    roles: ["admin"],
  },
  {
    to: "/settings",
    label: "Pengaturan Sekolah",
    icon: Settings,
    roles: ["admin"],
  },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const isAdmin = user?.role === "admin";

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const renderNavSection = (title: string, items: ReadonlyArray<NavItem>) => {
    const visible = items.filter((item) =>
      user ? item.roles.includes(user.role) : false
    );
    if (visible.length === 0) {
      return null;
    }

    return (
      <div className="space-y-1">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        {visible.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-slate-700 hover:bg-muted hover:text-foreground"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-card lg:flex">
        <div className="border-b px-5 py-4">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            SMAN 3 Bontang
          </p>
          <h1 className="mt-0.5 text-base font-bold tracking-tight">
            Absensi Akses Gerbang
          </h1>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {renderNavSection("Operasional Gerbang", OPERATIONAL_NAV)}
          {isAdmin && renderNavSection("Administrasi", ADMIN_NAV)}
        </nav>

        <div className="border-t p-4 text-xs text-muted-foreground">
          Sistem pencatatan bukti fisik masuk gerbang (bukan rekap absensi kelas).
        </div>
      </aside>

      {/* Sidebar Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-card shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  SMAN 3 Bontang
                </p>
                <p className="text-sm font-bold">Absensi Akses Gerbang</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
              {renderNavSection("Operasional Gerbang", OPERATIONAL_NAV)}
              {isAdmin && renderNavSection("Administrasi", ADMIN_NAV)}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
              <span className="sr-only">Buka menu</span>
            </Button>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-foreground">
                Panel Operasional &amp; Rekap Akses Gerbang
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="flex items-center gap-2.5 text-right">
                <div className="hidden sm:block">
                  <p className="text-sm font-semibold leading-tight">
                    {user.nama}
                  </p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                  {user.role === "admin" ? "Admin" : "Guru Piket"}
                </Badge>
              </div>
            )}

            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
