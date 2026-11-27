import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Sparkles, Search as SearchIcon, ArrowRight } from 'lucide-react';
import { searchImages, subscribeTaskEvents, fetchTaskStatus } from '../api/client';
import { SearchBar } from '../components/gallery/SearchBar';
import { ImageCard } from '../components/gallery/ImageCard';
import { Pagination } from '../components/gallery/Pagination';
import { LiveGenerationPanel } from '../components/gallery/LiveGenerationPanel';
import { ImageGridSkeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../context/ToastContext';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const query = (searchParams.get('q') || '').trim();
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [images, setImages] = useState([]);
  const [resultMeta, setResultMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Live auto-generation state
  const [genStatus, setGenStatus] = useState(null); // null | 'GENERATING' | 'COMPLETED' | 'FAILED'
  const [genMessage, setGenMessage] = useState('');
  const [newImageIds, setNewImageIds] = useState(() => new Set());
  const [completedCount, setCompletedCount] = useState(0);
  const [activeWorkers, setActiveWorkers] = useState(null);

  const sseUnsubRef = useRef(null);
  const pollTimerRef = useRef(null);

  const cleanupStreams = useCallback(() => {
    if (sseUnsubRef.current) {
      sseUnsubRef.current();
      sseUnsubRef.current = null;
    }
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => cleanupStreams, [cleanupStreams]);

  const executeSearch = useCallback(
    async (q, targetPage = 1) => {
      cleanupStreams();
      if (!q) {
        setImages([]);
        setResultMeta(null);
        setGenStatus(null);
        return;
      }

      setLoading(true);
      setError(null);
      setNewImageIds(new Set());
      setCompletedCount(0);

      try {
        const res = await searchImages(q, targetPage, 50);
        setImages(res.items || []);
        setResultMeta(res);

        if (res.has_task && res.task_id) {
          setGenStatus('GENERATING');
          setGenMessage(res.message || 'Generating fresh assets in the background...');
          setActiveWorkers(typeof res.active_workers === 'number' ? res.active_workers : null);

          const mergeGeneratedImage = (img) => {
            if (!img) return;
            setImages((prev) => {
              const filtered = prev.filter((item) => item.id !== img.id);
              return [{ ...img, is_closest: false }, ...filtered];
            });
            setNewImageIds((prev) => {
              const next = new Set(prev);
              next.add(img.id);
              return next;
            });
          };

          // Real-time SSE listener
          sseUnsubRef.current = subscribeTaskEvents(
            res.task_id,
            (eventType, eventData) => {
              if (eventType === 'job_started') {
                setGenMessage(eventData.message || 'AI engines are rendering your assets...');
              } else if (eventType === 'image_completed' && eventData.image) {
                mergeGeneratedImage(eventData.image);
                setCompletedCount((c) => c + 1);
                setGenMessage(eventData.message || `Rendered new image: ${eventData.image.name_en}`);
              } else if (eventType === 'task_completed') {
                if (eventData.image) mergeGeneratedImage(eventData.image);
                setGenStatus('COMPLETED');
                setGenMessage('All generated assets are now saved in the warehouse for future searches.');
                toast.success(`New assets for "${q}" are ready!`);
                cleanupStreams();
              } else if (eventType === 'task_failed') {
                setGenStatus('FAILED');
                setGenMessage(eventData.error || 'Generation task failed.');
                cleanupStreams();
              }
            },
            () => {
              // If SSE disconnects, rely on polling fallback
            }
          );

          // Polling safety net every 5s in case SSE proxy closes early
          pollTimerRef.current = setInterval(async () => {
            try {
              const st = await fetchTaskStatus(res.task_id);
              if (!st?.task) return;
              if (Array.isArray(st.images) && st.images.length > 0) {
                st.images.forEach(mergeGeneratedImage);
                setCompletedCount(st.images.length);
              }
              if (st.task.status === 'COMPLETED') {
                setGenStatus('COMPLETED');
                setGenMessage('Generation completed and persisted to the warehouse.');
                cleanupStreams();
              } else if (st.task.status === 'FAILED') {
                setGenStatus('FAILED');
                setGenMessage(st.task.error_message || 'Generation task failed.');
                cleanupStreams();
              }
            } catch {
              // Ignore transient polling errors
            }
          }, 5000);
        } else {
          setGenStatus(null);
        }
      } catch (err) {
        setError(err.message || 'Semantic search failed.');
      } finally {
        setLoading(false);
      }
    },
    [cleanupStreams, toast]
  );

  useEffect(() => {
    executeSearch(query, page);
  }, [query, page, executeSearch]);

  const handleSearch = (nextQuery) => {
    setSearchParams({ q: nextQuery });
  };

  const strongOrNew = images.filter((img) => !img.is_closest || newImageIds.has(img.id));
  const similarOnly = images.filter((img) => img.is_closest && !newImageIds.has(img.id));

  return (
    <div className="space-y-8">
      {/* Header & Search Input */}
      <div className="max-w-3xl mx-auto space-y-4 text-center pt-2">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Smart Semantic Search</h1>
          <p className="text-sm text-ink-secondary">
            Search by English name or natural-language description. Powered by CLIP embeddings with automatic live
            generation when a concept isn&apos;t in the warehouse yet.
          </p>
        </div>

        <div className="text-left pt-1">
          <SearchBar onSearch={handleSearch} initialValue={query} isLoading={loading} size="lg" />
        </div>
      </div>

      {/* Empty prompt state */}
      {!query && (
        <EmptyState
          icon={<SearchIcon className="w-6 h-6" />}
          title="Start searching the warehouse"
          description="Type an English subject or natural-language phrase above, or pick one of the popular prompts to explore CLIP semantic retrieval."
          action={
            <Button variant="secondary" onClick={() => navigate('/explore')}>
              Browse all images <ArrowRight className="w-4 h-4" />
            </Button>
          }
        />
      )}

      {/* Active Search Feedback */}
      {query && (
        <div className="space-y-6">
          {/* Live Auto-Generation Banner */}
          {genStatus && (
            <LiveGenerationPanel
              query={query}
              status={genStatus}
              message={genMessage}
              completedCount={completedCount}
              totalExpected={4}
              activeWorkers={activeWorkers}
            />
          )}

          {loading ? (
            <ImageGridSkeleton count={10} />
          ) : error ? (
            <ErrorState title="Search unavailable" message={error} onRetry={() => executeSearch(query, page)} />
          ) : (
            <>
              {/* Exact / Strong / Newly Generated Section */}
              {strongOrNew.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-lg font-bold text-ink">
                        Matches for &ldquo;{query}&rdquo;
                      </h2>
                      <Badge tone="brand">{strongOrNew.length} assets</Badge>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/studio?prompt=${encodeURIComponent(query)}`)}>
                      <Sparkles className="w-3.5 h-3.5" /> Generate more variations
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
                    {strongOrNew.map((img) => (
                      <ImageCard key={img.id} image={img} isNew={newImageIds.has(img.id)} />
                    ))}
                  </div>
                </section>
              )}

              {/* Semantically Similar Results (displayed immediately while generating!) */}
              {similarOnly.length > 0 && (
                <section className="space-y-4 pt-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap border-t border-line pt-6">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-ink">
                        Semantically Similar Assets
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary">
                        Closest visual concepts retrieved via CLIP vector similarity while new renders complete.
                      </p>
                    </div>
                    <Badge tone="neutral">{similarOnly.length} related</Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
                    {similarOnly.map((img) => (
                      <ImageCard key={img.id} image={img} />
                    ))}
                  </div>
                </section>
              )}

              {/* Truly empty warehouse case (zero assets indexed yet) */}
              {images.length === 0 && !genStatus && (
                <EmptyState
                  icon={<Sparkles className="w-6 h-6" />}
                  title={`No indexed assets yet for "${query}"`}
                  description="Trigger a dedicated generation task in AI Studio to create and index new images."
                  action={
                    <Button onClick={() => navigate(`/studio?prompt=${encodeURIComponent(query)}`)}>
                      <Sparkles className="w-4 h-4" /> Generate in AI Studio
                    </Button>
                  }
                />
              )}

              {resultMeta && resultMeta.total_pages > 1 && (
                <Pagination
                  page={page}
                  totalPages={resultMeta.total_pages}
                  totalItems={resultMeta.total}
                  onPageChange={(nextPage) => {
                    setSearchParams({ q: query, page: String(nextPage) });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
