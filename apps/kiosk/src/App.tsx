export default function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-8 text-center text-white">
      <div className="max-w-2xl rounded-3xl border-2 border-slate-700 bg-slate-900 p-10 shadow-2xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
          SMAN 3 Bontang
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
          Kiosk Akses Gerbang
        </h1>
        <p className="mt-4 text-lg text-slate-300">
          Fondasi aplikasi kiosk siap digunakan. Modul kamera, deteksi wajah lokal, dan
          overlay status akan diaktifkan pada Fase 1.
        </p>
      </div>
    </main>
  );
}
