import { cn } from "@/lib/utils";

export default function App() {
  return (
    <main className={cn("flex min-h-screen items-center justify-center bg-slate-50 p-6")}>
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          SMAN 3 Bontang
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Dashboard Guru Piket &amp; Admin
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Fondasi dashboard berbasis Vite + React + TypeScript + Tailwind CSS siap untuk
          integrasi komponen <code className="font-mono text-slate-800">shadcn/ui</code>{" "}
          dan autentikasi JWT pada Fase 2.
        </p>
      </section>
    </main>
  );
}
