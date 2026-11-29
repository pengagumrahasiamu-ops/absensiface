import { ShieldCheck } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./authContext";
import type { UserRole } from "./types";

interface ProtectedRouteProps {
  allowedRoles?: ReadonlyArray<UserRole>;
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Memverifikasi sesi pengguna...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border bg-card p-6 text-center shadow-xs">
        <ShieldCheck className="mx-auto h-10 w-10 text-destructive" />
        <h2 className="mt-3 text-lg font-semibold">Akses Terbatas</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Halaman ini hanya dapat diakses oleh akun dengan peran Administrator.
        </p>
      </div>
    );
  }

  return <Outlet />;
}
