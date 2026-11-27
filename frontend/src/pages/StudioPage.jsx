import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Sparkles,
  Wand2,
  RotateCcw,
  Sliders,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Dice5,
  ExternalLink,
} from 'lucide-react';
import {
  createGenerationTask,
  fetchTasks,
  fetchTaskStatus,
  retryTask,
  subscribeTaskEvents,
} from '../api/client';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { ImageCard } from '../components/gallery/ImageCard';
import { LiveGenerationPanel } from '../components/gallery/LiveGenerationPanel';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../context/ToastContext';

const STARTER_PROMPTS = [
  'golden fox',
  'vintage camera',
  'miniature lighthouse',
  'strawberry cupcake',
  'classic acoustic guitar',
  'space rocket',
];

export function StudioPage() {
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [prompt, setPrompt] = useState(searchParams.get('prompt') || '');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [variations, setVariations] = useState(4);
  const [seed, setSeed] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Active generation tracking
  const [activeTask, setActiveTask] = useState(null);
  const [liveImages, setLiveImages] = useState([]);
  const [liveMessage, setLiveMessage] = useState('');
  const [liveStatus, setLiveStatus] = useState(null);

  // Recent studio history
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const sseUnsubRef = useRef(null);
  const pollRef = useRef(null);

  const stopTracking = useCallback(() => {
    if (sseUnsubRef.current) {
      sseUnsubRef.current();
      sseUnsubRef.current = null;
    }
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => stopTracking, [stopTracking]);

  const loadHistory = useCallback(async () => {
    try {
      const data = await fetchTasks({ page: 1, pageSize: 10 });
      setHistory(data?.items || []);
    } catch {
      // Non-fatal
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const trackTask = useCallback(
    (taskId, promptLabel, expectedVariations = 4) => {
      stopTracking();
      setActiveTask({ id: taskId, prompt: promptLabel, variations: expectedVariations });
      setLiveImages([]);
      setLiveStatus('GENERATING');
      setLiveMessage('Dispatched to distributed AI workers via RabbitMQ...');

      const addImage = (img) => {
        if (!img) return;
        setLiveImages((prev) => {
          const rest = prev.filter((i) => i.id !== img.id);
          return [img, ...rest];
        });
      };

      sseUnsubRef.current = subscribeTaskEvents(taskId, (eventType, data) => {
        if (eventType === 'job_started') {
          setLiveMessage(data.message || 'AI engines are rendering your prompt...');
        } else if (eventType === 'image_completed' && data.image) {
          addImage(data.image);
          setLiveMessage(data.message || 'New render ready!');
          loadHistory();
        } else if (eventType === 'task_completed') {
          if (data.image) addImage(data.image);
          setLiveStatus('COMPLETED');
          setLiveMessage('All requested variations have completed and been stored in the warehouse.');
          toast.success('Studio generation complete!');
          stopTracking();
          loadHistory();
        } else if (eventType === 'task_failed') {
          setLiveStatus('FAILED');
          setLiveMessage(data.error || 'Generation task failed.');
          toast.error(data.error || 'Generation failed.');
          stopTracking();
          loadHistory();
        }
      });

      pollRef.current = setInterval(async () => {
        try {
          const st = await fetchTaskStatus(taskId);
          if (!st?.task) return;
          if (Array.isArray(st.images) && st.images.length > 0) {
            st.images.forEach(addImage);
          }
          if (st.task.status === 'COMPLETED') {
            setLiveStatus('COMPLETED');
            setLiveMessage('All requested variations completed.');
            stopTracking();
            loadHistory();
          } else if (st.task.status === 'FAILED') {
            setLiveStatus('FAILED');
            setLiveMessage(st.task.error_message || 'Generation failed.');
            stopTracking();
            loadHistory();
          }
        } catch {
          // Ignore transient poll error
        }
      }, 4500);
    },
    [stopTracking, loadHistory, toast]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 2) {
      setFormError('Please describe the subject you want to generate (at least 2 characters).');
      return;
    }
    if (seed !== '' && (!/^\d+$/.test(seed.trim()) || Number(seed) > 2147483647)) {
      setFormError('Seed must be a positive integer between 0 and 2,147,483,647.');
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const res = await createGenerationTask({
        prompt: trimmed,
        variations,
        negative_prompt: negativePrompt,
        seed: seed.trim() === '' ? null : Number(seed),
      });
      toast.info('Generation job queued.');
      trackTask(res.task_id, trimmed, res.variations || variations);
      loadHistory();
    } catch (err) {
      setFormError(err.message || 'Failed to queue generation task.');
      toast.error(err.message || 'Failed to start generation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (task) => {
    try {
      const res = await retryTask(task.id);
      toast.info(`Retrying "${task.query_raw}"...`);
      trackTask(res.task_id, task.query_raw, res.variations || 4);
      loadHistory();
    } catch (err) {
      toast.error(err.message || 'Could not retry task.');
    }
  };

  const statusTone = (st) => {
    if (st === 'COMPLETED') return 'success';
    if (st === 'FAILED') return 'danger';
    if (st === 'PROCESSING') return 'brand';
    return 'warning';
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">AI Studio</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Generate stylized assets with our distributed Stable Diffusion &amp; ComfyUI pipeline and stream outputs
            live into your warehouse.
          </p>
        </div>
        <Link
          to="/activity"
          className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
        >
          View full activity log <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Prompt & Real Supported Configuration Panel */}
        <Card className="lg:col-span-5 space-y-5">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <Wand2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Prompt Composer</h2>
              <p className="text-xs text-ink-muted">Enriched automatically for crisp studio output</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Textarea
              label="Subject / Prompt (English)"
              rows={3}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="e.g. miniature brass telescope, cute red panda, ceramic teapot..."
              error={formError}
              maxLength={200}
            />

            {/* Quick starters */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPrompt(item)}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg bg-surface-subtle hover:bg-brand-50 dark:hover:bg-brand-500/15 text-ink-secondary hover:text-brand-600 transition-colors"
                >
                  {item}
                </button>
              ))}
            </div>

            {/* Parallel Variations (maps directly to 1-4 RabbitMQ worker jobs) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-ink-secondary">
                  Parallel Variations
                </label>
                <span className="text-xs font-mono text-ink-muted">{variations} worker {variations === 1 ? 'job' : 'jobs'}</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setVariations(n)}
                    className={`h-9 rounded-xl text-sm font-semibold border transition-colors ${
                      variations === n
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-surface-elevated border-line text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-ink-muted">
                Dispatches {variations} high-priority {variations === 1 ? 'job' : 'jobs'} across available AI worker engines.
              </p>
            </div>

            {/* Advanced Options Toggle */}
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-semibold text-ink-secondary hover:text-ink inline-flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5" />
              {showAdvanced ? 'Hide advanced controls' : 'Advanced controls (negative prompt & seed)'}
            </button>

            {showAdvanced && (
              <div className="space-y-4 pt-2 border-t border-line animate-fade-in">
                <Textarea
                  label="Additional Negative Prompt (optional)"
                  rows={2}
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="Elements to avoid, e.g. dark shadows, clutter..."
                  maxLength={300}
                />

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Input
                      label="Seed (optional)"
                      type="number"
                      min={0}
                      max={2147483647}
                      value={seed}
                      onChange={(e) => setSeed(e.target.value)}
                      placeholder="Leave blank for random"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="icon"
                    title="Generate random seed"
                    onClick={() => setSeed(String(Math.floor(Math.random() * 9999999)))}
                    className="h-10 w-10 shrink-0"
                  >
                    <Dice5 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              <Sparkles className="w-4 h-4" />
              Generate {variations} {variations === 1 ? 'Asset' : 'Assets'}
            </Button>
          </form>
        </Card>

        {/* Right: Live Preview & Generation Output Canvas */}
        <div className="lg:col-span-7 space-y-6">
          {activeTask && liveStatus ? (
            <div className="space-y-4">
              <LiveGenerationPanel
                query={activeTask.prompt}
                status={liveStatus}
                message={liveMessage}
                completedCount={liveImages.length}
                totalExpected={activeTask.variations}
              />

              {liveImages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-2 gap-4">
                  {liveImages.map((img) => (
                    <ImageCard key={img.id} image={img} isNew />
                  ))}
                </div>
              )}

              {liveStatus === 'FAILED' && (
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRetry({ id: activeTask.id, query_raw: activeTask.prompt })}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry generation
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Ready to create"
              description="Enter a subject in the Prompt Composer and click Generate. Rendered images stream here in real time and are automatically saved to the warehouse."
            />
          )}

          {/* Recent Generation Queue & History */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">Recent Generation Queue</h2>
              <span className="text-xs text-ink-muted">Latest 10 tasks</span>
            </div>

            {historyLoading ? (
              <Card className="animate-pulse h-32" />
            ) : history.length === 0 ? (
              <Card className="text-center py-8 text-sm text-ink-muted">
                No generation tasks recorded yet.
              </Card>
            ) : (
              <div className="bg-surface-elevated border border-line rounded-2xl divide-y divide-line overflow-hidden">
                {history.map((task) => (
                  <div
                    key={task.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-ink capitalize truncate">
                          {task.query_raw}
                        </span>
                        <Badge tone={statusTone(task.status)} dot pulse={task.status === 'PROCESSING'}>
                          {task.status}
                        </Badge>
                        <span className="text-[11px] font-mono text-ink-muted uppercase">{task.kind}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(task.created_at).toLocaleString()}
                        </span>
                        <span>
                          {task.jobs_completed || 0}/{task.jobs_total || task.variations || 0} completed
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.images?.slice(0, 3).map((img) => (
                        <Link
                          key={img.id}
                          to={`/images/${img.id}`}
                          className="w-9 h-9 rounded-lg overflow-hidden border border-line block shrink-0 hover:ring-2 hover:ring-brand-500 transition-all"
                        >
                          <img src={img.thumb_url || img.url} alt={img.subject} className="w-full h-full object-cover" />
                        </Link>
                      ))}

                      {(task.status === 'FAILED' || task.status === 'COMPLETED') && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleRetry(task)}
                          title="Run this prompt again"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Retry
                        </Button>
                      )}
                      {(task.status === 'QUEUED' || task.status === 'PROCESSING') && (
                        <Button
                          variant="subtle"
                          size="xs"
                          onClick={() => trackTask(task.id, task.query_raw, task.variations || 4)}
                        >
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Watch
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
