import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Grid2x2,
  LayoutGrid,
  SlidersHorizontal,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { fetchImagesPage, fetchCategories } from '../api/client';
import { ImageCard } from '../components/gallery/ImageCard';
import { Pagination } from '../components/gallery/Pagination';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Input';
import { ImageGridSkeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const category = searchParams.get('category') || 'all';
  const sort = searchParams.get('sort') || 'newest';
  const ext = searchParams.get('ext') || 'all';
  const filterText = searchParams.get('q') || '';

  const [quickInput, setQuickInput] = useState(filterText);
  const [compact, setCompact] = useState(false);
  const [images, setImages] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const updateParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all' || (k === 'page' && v === 1)) {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    }
    setSearchParams(next);
  };

  const loadGallery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchImagesPage({
        page,
        pageSize: 50,
        category,
        sort,
        ext,
        q: filterText,
      });
      setImages(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.total_pages || 1);
    } catch (err) {
      setError(err.message || 'Failed to load gallery assets.');
    } finally {
      setLoading(false);
    }
  }, [page, category, sort, ext, filterText]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  useEffect(() => {
    fetchCategories()
      .then((res) => setCategories(res?.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setQuickInput(filterText);
  }, [filterText]);

  // Auto-refresh page 1 newest view quietly every 12 seconds
  useEffect(() => {
    if (page !== 1 || sort !== 'newest' || filterText || category !== 'all' || ext !== 'all') return;
    const timer = setInterval(async () => {
      try {
        const data = await fetchImagesPage({ page: 1, pageSize: 50, sort: 'newest' });
        if (data?.items?.length) {
          setImages((prev) => (prev.length === 0 || prev[0].id !== data.items[0].id ? data.items : prev));
          setTotal(data.total || 0);
          setTotalPages(data.total_pages || 1);
        }
      } catch {
        // Silent background refresh
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [page, sort, filterText, category, ext]);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    updateParams({ q: quickInput.trim(), page: 1 });
  };

  const hasActiveFilters = category !== 'all' || ext !== 'all' || Boolean(filterText) || sort !== 'newest';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Explore Gallery</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Browse the centralized image warehouse — 50 newest assets per page, filterable by category and format.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="secondary" size="sm" onClick={loadGallery} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => navigate('/studio')}>
            <Sparkles className="w-3.5 h-3.5" />
            Generate
          </Button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <form onSubmit={handleFilterSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Filter gallery by title or subject..."
            className="w-full h-10 pl-10 pr-20 rounded-xl bg-surface-elevated border border-line focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none text-sm text-ink placeholder:text-ink-muted"
          />
          {quickInput && (
            <button
              type="button"
              onClick={() => {
                setQuickInput('');
                updateParams({ q: '', page: 1 });
              }}
              aria-label="Clear filter"
              className="absolute right-14 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 px-2.5 rounded-lg bg-surface-subtle hover:bg-brand-50 dark:hover:bg-brand-500/20 text-xs font-semibold text-ink-secondary hover:text-brand-600 transition-colors"
          >
            Filter
          </button>
        </form>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-36">
            <Select
              aria-label="Sort images"
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value, page: 1 })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="fastest">Fastest render</option>
              <option value="name">Name (A–Z)</option>
            </Select>
          </div>

          <div className="w-32">
            <Select
              aria-label="Filter by format"
              value={ext}
              onChange={(e) => updateParams({ ext: e.target.value, page: 1 })}
            >
              <option value="all">All formats</option>
              <option value="jpg">JPG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
            </Select>
          </div>

          <div className="inline-flex rounded-xl border border-line bg-surface-elevated p-0.5">
            <button
              type="button"
              onClick={() => setCompact(false)}
              aria-label="Comfortable grid"
              className={`p-2 rounded-lg transition-colors ${
                !compact ? 'bg-surface-subtle text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCompact(true)}
              aria-label="Compact grid"
              className={`p-2 rounded-lg transition-colors ${
                compact ? 'bg-surface-subtle text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Chips */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          <button
            type="button"
            onClick={() => updateParams({ category: 'all', page: 1 })}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors shrink-0 ${
              category === 'all'
                ? 'bg-brand-600 text-white'
                : 'bg-surface-elevated border border-line text-ink-secondary hover:text-ink'
            }`}
          >
            All categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.category}
              type="button"
              onClick={() => updateParams({ category: cat.category, page: 1 })}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize transition-colors shrink-0 inline-flex items-center gap-1.5 ${
                category === cat.category
                  ? 'bg-brand-600 text-white'
                  : 'bg-surface-elevated border border-line text-ink-secondary hover:text-ink'
              }`}
            >
              <span>{cat.category}</span>
              <span className="opacity-70 font-mono text-[11px]">{cat.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Results Count Bar */}
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>
          Showing <strong className="text-ink">{images.length}</strong> of{' '}
          <strong className="text-ink">{total.toLocaleString()}</strong> assets
          {page > 1 ? ` (page ${page})` : ''}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              setQuickInput('');
              setSearchParams({});
            }}
            className="text-brand-600 dark:text-brand-400 font-semibold hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Grid */}
      {loading ? (
        <ImageGridSkeleton count={15} compact={compact} />
      ) : error ? (
        <ErrorState title="Could not load gallery" message={error} onRetry={loadGallery} />
      ) : images.length === 0 ? (
        <EmptyState
          title="No assets match your current filters"
          description={
            filterText
              ? `Try running a semantic search for "${filterText}" to discover similar images or trigger AI generation automatically.`
              : 'Clear active filters or generate fresh visuals in AI Studio.'
          }
          action={
            filterText ? (
              <Button onClick={() => navigate(`/search?q=${encodeURIComponent(filterText)}`)}>
                <Sparkles className="w-4 h-4" /> Semantic Search &ldquo;{filterText}&rdquo;
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setSearchParams({})}>
                Reset all filters
              </Button>
            )
          }
        />
      ) : (
        <div
          className={
            compact
              ? 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3'
              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5'
          }
        >
          {images.map((img) => (
            <ImageCard key={img.id} image={img} compact={compact} />
          ))}
        </div>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
        isLoading={loading}
        onPageChange={(nextPage) => {
          updateParams({ page: nextPage });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
