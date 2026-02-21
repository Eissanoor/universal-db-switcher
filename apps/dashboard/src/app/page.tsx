'use client';

import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-slate-800 mb-4">
          Universal DB Switcher Dashboard
        </h1>
        <p className="text-slate-600 mb-8">
          Migrate data between MongoDB, MySQL, and more with real-time progress.
        </p>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h2 className="text-lg font-semibold text-slate-800 mb-2">Migration</h2>
          <p className="text-slate-600 text-sm mb-4">
            Configure source and target databases and run a migration with live progress over WebSocket.
          </p>
          <Link
            href="/migrate"
            className="inline-block px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition"
          >
            Open migration page →
          </Link>
        </div>
      </div>
    </main>
  );
}
