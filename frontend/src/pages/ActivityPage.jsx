import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Activity, RefreshCw, RotateCcw, Clock, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { fetchTasks, retryTask } from '../api/client';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Pagination } from '../components/gallery/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { useToast } from '../context/ToastContext';

const STATUS_TABS = [
  { key: 'all', label: 'All Tasks' },
  { key: 'PROCESSING', label: 'Processing' },
  { key: 'QUEUED', label: 'Queued' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'FAILED', label: 'Failed' },
];

export function ActivityPage() {
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryingId, setRetryingId] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadTasks = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchTasks({ status, page, pageSize: 20 });
      setTasks(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.total_pages || 1);
    } catch (err) {
      setError(err.message || 'Could not load activity history.');
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    setLoading(true);
    loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(loadTasks, 8000);
    return () => clearInterval(id);
  }, [autoRefresh, loadTasks]);

  const handleRetry = async (taskId) => {
    setRetryingId(taskId);
    try {
      await retryTask(taskId);
      toast.success('Retry task queued.');
      loadTasks();
    } catch (err) {
      toast.error(err.message || 'Retry failed.');
    } finally {
      setRetryingId(null);
    }
  };

  const badgeTone = (st) => {
    if (st === 'COMPLETED') return 'success';
    if (st === 'FAILED') return 'danger';
    if (st === 'PROCESSING') return 'brand';
    return 'warning';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Activity &amp; Generation History
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Monitor queued, in-progress, completed, and failed AI generation tasks in real time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={autoRefresh ? 'subtle' : 'secondary'}
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
          >
            <Activity className="w-3.5 h-3.5" />
            {autoRefresh ? 'Live Polling On' : 'Live Polling Off'}
          </Button>
          <Button variant="secondary" size="sm" onClick={loadTasks}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setStatus(tab.key);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors shrink-0 ${
              status === tab.key
                ? 'bg-brand-600 text-white'
                : 'bg-surface-elevated border border-line text-ink-secondary hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorState title="Could not fetch generation activity" message={error} onRetry={loadTasks} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-6 h-6" />}
          title="No tasks match this filter"
          description="Search for an unindexed concept or launch a render in AI Studio to see live generation tracking here."
        />
      ) : (
        <div className="bg-surface-elevated border border-line rounded-2xl divide-y divide-line overflow-hidden shadow-soft">
          {tasks.map((task) => {
            const isActive = task.status === 'QUEUED' || task.status === 'PROCESSING';
            const durationSec =
              task.finished_at && task.created_at
                ? ((new Date(task.finished_at) - new Date(task.created_at)) / 1000).toFixed(1)
                : null;

            return (
              <div
                key={task.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-surface-subtle/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-ink capitalize">
                      {task.query_raw}
                    </span>
                    <Badge tone={badgeTone(task.status)} dot pulse={isActive}>
                      {task.status}
                    </Badge>
                    <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted">
                      {task.kind}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 flex-wrap text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(task.created_at).toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {isActive ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-500" />
                      ) : task.status === 'FAILED' ? (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      {task.jobs_completed || 0} completed
                      {task.jobs_failed > 0 ? ` · ${task.jobs_failed} failed` : ''}
                      {task.jobs_active > 0 ? ` · ${task.jobs_active} active` : ''}
                    </span>
                    {durationSec && <span className="font-mono">{durationSec}s total</span>}
                  </div>

                  {task.error_message && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-3 py-1.5 rounded-lg inline-block">
                      {task.error_message}
                    </p>
                  )}
                </div>

                {/* Output thumbnails + Retry */}
                <div className="flex items-center gap-2.5 shrink-0">
                  {task.images?.length > 0 && (
                    <div className="flex items-center -space-x-2">
                      {task.images.slice(0, 4).map((img) => (
                        <Link
                          key={img.id}
                          to={`/images/${img.id}`}
                          title={img.name_en}
                          className="w-11 h-11 rounded-xl overflow-hidden border-2 border-surface-elevated shadow-soft hover:z-10 hover:scale-105 transition-transform"
                        >
                          <img src={img.thumb_url || img.url} alt={img.subject} className="w-full h-full object-cover" />
                        </Link>
                      ))}
                    </div>
                  )}

                  {!isActive && (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={retryingId === task.id}
                      onClick={() => handleRetry(task.id)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} totalItems={total} onPageChange={setPage} />
    </div>
  );
}
