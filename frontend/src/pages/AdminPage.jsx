import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  RefreshCw,
  Server,
  Database,
  HardDrive,
  Cpu,
  Terminal,
  Activity,
  Lock,
} from 'lucide-react';
import { fetchAdminOverview, fetchAdminLogs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';

export function AdminPage() {
  const { isAuthenticated, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logLevel, setLogLevel] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, lg] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminLogs({ limit: 80, level: logLevel }),
      ]);
      setOverview(ov);
      setLogs(lg.logs || []);
    } catch (err) {
      setError(err.message || 'Unable to load administration telemetry.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, logLevel]);

  useEffect(() => {
    if (!authLoading && isAdmin) {
      loadAdminData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAdmin, loadAdminData]);

  if (!authLoading && (!isAuthenticated || !isAdmin)) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          icon={<Lock className="w-6 h-6" />}
          title="Administrator Access Required"
          description="Infrastructure health, AI worker telemetry, queue status, and operational logs are restricted to authorized platform administrators."
          action={
            !isAuthenticated ? (
              <Button onClick={() => navigate('/login')}>Sign in as Administrator</Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate('/')}>
                Return to Discover
              </Button>
            )
          }
        />
      </div>
    );
  }

  const healthTone = (st) => {
    if (st === 'healthy') return 'success';
    if (st === 'fallback') return 'warning';
    return 'danger';
  };

  const formatBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2">
            <Badge tone="brand">Restricted Operations</Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-brand-500" />
            Administration Console
          </h1>
          <p className="text-sm text-ink-secondary">
            Real-time service health, distributed AI worker telemetry, RabbitMQ queue metrics, and backend logs.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadAdminData} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </Button>
      </div>

      {error ? (
        <ErrorState title="Failed to fetch admin telemetry" message={error} onRetry={loadAdminData} />
      ) : loading || !overview ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-surface-subtle" />
          ))}
        </div>
      ) : (
        <>
          {/* Service Health Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted inline-flex items-center gap-1.5">
                  <Database className="w-4 h-4" /> PostgreSQL + pgvector
                </span>
                <Badge tone={healthTone(overview.services?.database?.status)} dot>
                  {overview.services?.database?.status || 'unknown'}
                </Badge>
              </div>
              <p className="text-xl font-extrabold font-mono text-ink">
                {(overview.summary?.total_images || 0).toLocaleString()} assets
              </p>
              <p className="text-xs text-ink-muted">
                +{overview.summary?.last_24h_images || 0} in last 24h &middot; {overview.summary?.total_users || 0} users
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted inline-flex items-center gap-1.5">
                  <Activity className="w-4 h-4" /> RabbitMQ Queue
                </span>
                <Badge tone={healthTone(overview.services?.queue?.status)} dot>
                  {overview.services?.queue?.status || 'unknown'}
                </Badge>
              </div>
              <p className="text-xl font-extrabold font-mono text-ink">
                {overview.services?.queue?.messageCount || 0} pending
              </p>
              <p className="text-xs text-ink-muted">
                {overview.services?.queue?.consumerCount || 0} active queue consumers
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted inline-flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4" /> MinIO Storage
                </span>
                <Badge tone={healthTone(overview.services?.storage?.status)} dot>
                  {overview.services?.storage?.status || 'unknown'}
                </Badge>
              </div>
              <p className="text-xl font-extrabold font-mono text-ink">
                {formatBytes(overview.summary?.tracked_bytes)}
              </p>
              <p className="text-xs text-ink-muted">
                Bucket: {overview.services?.storage?.bucket || 'images'}
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted inline-flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" /> CLIP Embedding
                </span>
                <Badge tone={healthTone(overview.services?.embedding?.status)} dot>
                  {overview.services?.embedding?.status || 'unknown'}
                </Badge>
              </div>
              <p className="text-xl font-extrabold font-mono text-ink">
                {overview.services?.embedding?.clip_loaded ? 'ViT-B/32 Live' : 'Fallback Mode'}
              </p>
              <p className="text-xs text-ink-muted">
                API uptime: {Math.floor((overview.uptime_seconds || 0) / 60)}m
              </p>
            </Card>
          </div>

          {/* Generation Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="py-4">
              <p className="text-xs text-ink-muted">Total Tasks</p>
              <p className="text-2xl font-extrabold font-mono text-ink mt-1">{overview.summary?.total_tasks || 0}</p>
            </Card>
            <Card className="py-4">
              <p className="text-xs text-ink-muted">Active Tasks</p>
              <p className="text-2xl font-extrabold font-mono text-brand-600 mt-1">{overview.summary?.active_tasks || 0}</p>
            </Card>
            <Card className="py-4">
              <p className="text-xs text-ink-muted">Completed</p>
              <p className="text-2xl font-extrabold font-mono text-emerald-600 mt-1">{overview.summary?.completed_tasks || 0}</p>
            </Card>
            <Card className="py-4">
              <p className="text-xs text-ink-muted">Failed</p>
              <p className="text-2xl font-extrabold font-mono text-rose-600 mt-1">{overview.summary?.failed_tasks || 0}</p>
            </Card>
          </div>

          {/* Distributed AI Worker Fleet */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink flex items-center gap-2">
                <Server className="w-4 h-4 text-brand-500" />
                Distributed AI Worker Fleet
              </h2>
              <span className="text-xs text-ink-muted">
                {overview.summary?.online_workers || 0} / {overview.summary?.total_workers || 0} online
              </span>
            </div>

            <div className="overflow-x-auto bg-surface-elevated border border-line rounded-2xl shadow-soft">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-surface-subtle text-ink-secondary font-semibold border-b border-line">
                  <tr>
                    <th className="py-3 px-4">Worker Code</th>
                    <th className="py-3 px-4">Node</th>
                    <th className="py-3 px-4">Model Architecture</th>
                    <th className="py-3 px-4 text-right">Assets</th>
                    <th className="py-3 px-4 text-right">Avg Latency</th>
                    <th className="py-3 px-4 text-right">Free VRAM</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(overview.workers || []).map((w) => {
                    const tone =
                      w.worker_status === 'ONLINE'
                        ? 'success'
                        : w.worker_status === 'BUSY'
                        ? 'warning'
                        : 'neutral';
                    return (
                      <tr key={w.ai_code} className="hover:bg-surface-subtle/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-ink">{w.ai_code}</td>
                        <td className="py-3 px-4 font-mono text-xs text-ink-secondary">{w.vm}</td>
                        <td className="py-3 px-4 text-ink">{w.model_id}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-ink">
                          {(w.total_images || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-ink-secondary">
                          {w.avg_gen_ms ? `${(w.avg_gen_ms / 1000).toFixed(2)}s` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-ink-secondary">
                          {w.vram_free_mb ? `${w.vram_free_mb} MB` : 'CPU / N/A'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge tone={tone} dot pulse={w.worker_status === 'BUSY'}>
                            {w.worker_status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Operational Logs */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-lg font-bold text-ink flex items-center gap-2">
                <Terminal className="w-4 h-4 text-brand-500" />
                Recent Operational Logs
              </h2>
              <div className="flex items-center gap-1.5">
                {['all', 'info', 'warn', 'error'].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLogLevel(lvl)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold uppercase transition-colors ${
                      logLevel === lvl
                        ? 'bg-brand-600 text-white'
                        : 'bg-surface-elevated border border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-950 text-slate-200 border border-slate-800 rounded-2xl p-4 font-mono text-xs max-h-96 overflow-y-auto space-y-1.5">
              {logs.length === 0 ? (
                <p className="text-slate-500">No log entries captured yet.</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="text-slate-500 shrink-0">
                      {new Date(entry.ts).toLocaleTimeString()}
                    </span>
                    <span
                      className={`uppercase font-bold shrink-0 w-12 ${
                        entry.level === 'error'
                          ? 'text-rose-400'
                          : entry.level === 'warn'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {entry.level}
                    </span>
                    <span className="text-indigo-400 shrink-0">[{entry.module}]</span>
                    <span className="text-slate-200 break-all">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
