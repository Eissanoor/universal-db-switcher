'use client';

import { useState } from 'react';

export default function Home() {
  const [status, setStatus] = useState<string>('Ready');

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold mb-8">
          Universal DB Switcher Dashboard
        </h1>
        <div className="bg-white rounded-lg shadow p-6">
          <p className="text-gray-600 mb-4">
            Status: <span className="font-semibold">{status}</span>
          </p>
          <p className="text-sm text-gray-500">
            Dashboard connected to core-engine package.
          </p>
        </div>
      </div>
    </main>
  );
}
