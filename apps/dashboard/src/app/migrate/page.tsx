'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const SOCKET_PATH = '/socket.io';

type DbType = 'mongodb' | 'mysql';

interface DbConfig {
  type: DbType;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  connectionString: string;
}

const initialConfig: DbConfig = {
  type: 'mongodb',
  host: 'localhost',
  port: '27017',
  database: '',
  username: '',
  password: '',
  connectionString: '',
};

interface ProgressPayload {
  jobId: string;
  step: string;
  percentage: number;
  message?: string;
  timestamp: string;
}

export default function MigratePage() {
  const [source, setSource] = useState<DbConfig>({ ...initialConfig });
  const [target, setTarget] = useState<DbConfig>({
    ...initialConfig,
    type: 'mysql',
    port: '3306',
  });
  const [jobId, setJobId] = useState<string | null>(null);
  const [step, setStep] = useState<string>('');
  const [percentage, setPercentage] = useState<number>(0);
  const [message, setMessage] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string>('');
  const [resultSummary, setResultSummary] = useState<string>('');
  const socketRef = useRef<Socket | null>(null);

  const buildBody = useCallback((config: DbConfig) => {
    if (config.connectionString.trim()) {
      return { connectionString: config.connectionString.trim(), type: config.type };
    }
    return {
      type: config.type,
      host: config.host || 'localhost',
      port: config.port ? parseInt(config.port, 10) : undefined,
      database: config.database || undefined,
      username: config.username || undefined,
      password: config.password || undefined,
    };
  }, []);

  const startMigration = useCallback(async () => {
    setError('');
    setResultSummary('');
    setStatus('running');
    setStep('Starting...');
    setPercentage(0);
    setMessage('');

    const sourceConfig = buildBody(source);
    const targetConfig = buildBody(target);

    try {
      const res = await fetch(`${API_URL}/api/migrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceConfig,
          targetConfig,
          options: { batchSize: 1000 },
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      const id = data.jobId;
      if (!id) throw new Error('No jobId returned');
      setJobId(id);

      const socket = io(API_URL, { path: SOCKET_PATH });
      socketRef.current = socket;
      socket.emit('subscribe', { jobId: id });
      socket.on('migration:progress', (payload: ProgressPayload) => {
        setStep(payload.step);
        setPercentage(payload.percentage);
        setMessage(payload.message || '');
        if (payload.step === 'completed') {
          setStatus('success');
          setResultSummary(payload.message || 'Migration completed.');
          socket.emit('unsubscribe', { jobId: id });
          socket.disconnect();
          socketRef.current = null;
        }
        if (payload.step === 'failed') {
          setStatus('error');
          setError(payload.message || 'Migration failed.');
          socket.emit('unsubscribe', { jobId: id });
          socket.disconnect();
          socketRef.current = null;
        }
      });
      socket.on('connect_error', () => {
        setMessage('Real-time updates unavailable; check job status via API.');
      });
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Failed to start migration');
    }
  }, [source, target, buildBody]);

  useEffect(() => {
    if (status !== 'running' || !jobId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/api/job/${jobId}`);
        if (!res.ok) return;
        const job = await res.json();
        setStep((s) => s || job.status);
        setPercentage((p) => (job.progress ?? 0) > p ? job.progress : p);
        if (job.status === 'completed') {
          setResultSummary(
            job.result
              ? `Migrated ${job.result.rowsMigrated} rows across ${job.result.tablesProcessed?.length ?? 0} table(s).`
              : message
          );
          setStatus('success');
          if (socketRef.current) {
            socketRef.current.emit('unsubscribe', { jobId });
            socketRef.current.disconnect();
            socketRef.current = null;
          }
          clearInterval(interval);
        }
        if (job.status === 'failed') {
          setError(job.error || 'Migration failed');
          setStatus('error');
          if (socketRef.current) {
            socketRef.current.emit('unsubscribe', { jobId });
            socketRef.current.disconnect();
            socketRef.current = null;
          }
          clearInterval(interval);
        }
      } catch {
        // ignore poll errors
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [status, jobId, message]);

  const updateSource = (k: keyof DbConfig, v: string) =>
    setSource((s) => ({ ...s, [k]: v }));
  const updateTarget = (k: keyof DbConfig, v: string) =>
    setTarget((t) => ({ ...t, [k]: v }));

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-800 mb-2">
          Database Migration
        </h1>
        <p className="text-slate-600 mb-8">
          Configure source and target databases, then start the migration. Progress is streamed in real time.
        </p>

        <div className="grid gap-8 md:grid-cols-2 mb-8">
          <ConfigForm
            title="Source"
            config={source}
            onChange={updateSource}
          />
          <ConfigForm
            title="Target"
            config={target}
            onChange={updateTarget}
          />
        </div>

        <div className="flex flex-col gap-6">
          <button
            type="button"
            onClick={startMigration}
            disabled={status === 'running'}
            className="w-full md:w-auto px-6 py-3 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {status === 'running' ? 'Migration in progress…' : 'Start migration'}
          </button>

          {(status === 'running' || jobId) && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">
                Progress
                {jobId && (
                  <span className="ml-2 text-sm font-normal text-slate-500">
                    Job: {jobId}
                  </span>
                )}
              </h2>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Step</span>
                  <span className="font-medium text-slate-800 capitalize">{step || '—'}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-3">
                  <div
                    className="h-3 rounded-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <p className="text-sm text-slate-600">{percentage}%</p>
                {message && (
                  <p className="text-sm text-slate-700 mt-2">{message}</p>
                )}
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-green-800">
              <p className="font-semibold">Migration completed successfully</p>
              {resultSummary && <p className="mt-2 text-sm">{resultSummary}</p>}
            </div>
          )}

          {status === 'error' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
              <p className="font-semibold">Migration failed</p>
              {error && <p className="mt-2 text-sm">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function ConfigForm({
  title,
  config,
  onChange,
}: {
  title: string;
  config: DbConfig;
  onChange: (k: keyof DbConfig, v: string) => void;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-800 mb-4">{title}</h2>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
          <select
            value={config.type}
            onChange={(e) => onChange('type', e.target.value as DbType)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="mongodb">MongoDB</option>
            <option value="mysql">MySQL</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Connection string <span className="text-slate-400">(optional)</span>
          </label>
          <input
            type="text"
            placeholder="mongodb://localhost:27017/db or mysql://user:pass@localhost/db"
            value={config.connectionString}
            onChange={(e) => onChange('connectionString', e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Host</label>
            <input
              type="text"
              placeholder="localhost"
              value={config.host}
              onChange={(e) => onChange('host', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Port</label>
            <input
              type="text"
              placeholder={config.type === 'mongodb' ? '27017' : '3306'}
              value={config.port}
              onChange={(e) => onChange('port', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Database</label>
          <input
            type="text"
            value={config.database}
            onChange={(e) => onChange('database', e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Username</label>
            <input
              type="text"
              value={config.username}
              onChange={(e) => onChange('username', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              value={config.password}
              onChange={(e) => onChange('password', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
