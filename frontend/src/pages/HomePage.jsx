import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  Search,
  Layers,
  Cpu,
  Zap,
  Database,
  Clock,
  FolderHeart,
} from 'lucide-react';
import { fetchImagesPage, fetchCategories, fetchStats } from '../api/client';
import { SearchBar } from '../components/gallery/SearchBar';
import { ImageCard } from '../components/gallery/ImageCard';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { ImageGridSkeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';

export function HomePage() {
  const navigate = useNavigate();
  const [recentImages, setRecentImages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [imgData, catData, statData] = await Promise.all([
        fetchImagesPage({ page: 1, pageSize: 15, sort: 'newest' }),
        fetchCategories().catch(() => ({ categories: [] })),
        fetchStats().catch(() => null),
      ]);
      setRecentImages(imgData?.items || []);
      setCategories(catData?.categories || []);
      setStats(statData);
    } catch (err) {
      setError(err.message || 'Unable to connect to the warehouse API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSearch = (query) => {
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  const featuredImages = recentImages.slice(0, 5);
  const latestFeed = recentImages.slice(0, 15);

  return (
    <div className="space-y-16">
      {/* Hero Section */}
      <section className="relative pt-10 sm:pt-16 pb-6">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2">
            <Badge tone="brand" dot pulse={Boolean(stats?.online_workers > 0)}>
              {stats
                ? `${stats.total_images.toLocaleString()} indexed assets · ${stats.online_workers} active AI engines`
                : 'AI-Powered Visual Asset Platform'}
            </Badge>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight text-ink leading-[1.1]">
            Discover, generate, and manage visual assets in one intelligent warehouse
          </h1>

          <p className="text-base sm:text-lg text-ink-secondary max-w-2xl mx-auto leading-relaxed">
            Search semantically with CLIP embeddings. If an asset doesn&apos;t exist yet, our distributed AI engines
            generate it on demand, stream it live, and save it for instant reuse.
          </p>

          {/* Main Intelligent Search Bar */}
          <div className="max-w-3xl mx-auto pt-2 text-left">
            <SearchBar onSearch={handleSearch} size="lg" />
          </div>

          {/* Primary CTAs */}
          <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
            <Button size="lg" onClick={() => navigate('/studio')}>
              <Sparkles className="w-4 h-4" />
              Open AI Studio
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate('/explore')}>
              Browse Gallery
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* Featured Visual Strip (when images exist) */}
      {!loading && featuredImages.length > 0 && (
        <section aria-labelledby="featured-heading" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="featured-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                Featured Highlights
              </h2>
              <p className="text-sm text-ink-secondary mt-0.5">
                Fresh visual assets indexed with vector embeddings and ready for instant download.
              </p>
            </div>
            <Link
              to="/explore"
              className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              Explore all <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {featuredImages.map((img) => (
              <ImageCard key={img.id} image={img} />
            ))}
          </div>
        </section>
      )}

      {/* Popular Categories */}
      {categories.length > 0 && (
        <section aria-labelledby="categories-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="categories-heading" className="text-lg sm:text-xl font-bold tracking-tight text-ink">
              Popular Categories
            </h2>
            <Link
              to="/explore"
              className="text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink transition-colors"
            >
              View full catalog
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {categories.slice(0, 12).map((cat) => (
              <Link
                key={cat.category}
                to={`/explore?category=${encodeURIComponent(cat.category)}`}
                className="group p-4 rounded-2xl bg-surface-elevated border border-line hover:border-brand-400 dark:hover:border-brand-500/60 shadow-soft hover:shadow-card transition-all flex items-center justify-between gap-2"
              >
                <span className="text-sm font-semibold text-ink capitalize group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate">
                  {cat.category}
                </span>
                <span className="text-xs font-mono text-ink-muted bg-surface-subtle px-2 py-0.5 rounded-full">
                  {cat.count}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently Added Gallery */}
      <section aria-labelledby="recent-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="recent-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Recently Added Assets
            </h2>
            <p className="text-sm text-ink-secondary mt-0.5">
              Continuously expanded by search-triggered rendering and automated creative curation.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/explore')}>
            View 50 per page <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {loading ? (
          <ImageGridSkeleton count={10} />
        ) : error ? (
          <ErrorState title="Could not load warehouse assets" message={error} onRetry={loadData} />
        ) : latestFeed.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="Your warehouse is ready for its first assets"
            description="Search for any visual concept or open AI Studio to generate and index your first images."
            action={
              <Button onClick={() => navigate('/studio')}>
                <Sparkles className="w-4 h-4" /> Generate in AI Studio
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
            {latestFeed.map((img) => (
              <ImageCard key={img.id} image={img} />
            ))}
          </div>
        )}
      </section>

      {/* Product Capabilities & Live Warehouse Metrics */}
      <section aria-labelledby="how-heading" className="space-y-8 pt-4">
        <div className="max-w-2xl">
          <h2 id="how-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Built for instant discovery and zero dead ends
          </h2>
          <p className="text-sm sm:text-base text-ink-secondary mt-1.5">
            Every query combines lexical matching with 512-dimensional CLIP vector search, backed by distributed
            diffusion workers and centralized object storage.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card>
            <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4">
              <Search className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-ink">Hybrid CLIP Semantic Search</h3>
            <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
              Find assets by exact name or natural-language concept using pgvector cosine similarity and trigram
              ranking.
            </p>
          </Card>

          <Card>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-ink">On-Demand Distributed Rendering</h3>
            <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
              Missing a visual? Smart Image Warehouse shows closest matches immediately while queuing real-time AI
              generation over Server-Sent Events.
            </p>
          </Card>

          <Card>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
              <FolderHeart className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-ink">Personal Library &amp; Reuse</h3>
            <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
              Organize generated and uploaded assets into collections, inspect full generation metadata, and reuse every
              saved render in future searches.
            </p>
          </Card>
        </div>

        {/* Real Live Warehouse Telemetry Bar (only rendered when live API data arrives) */}
        {stats && (
          <Card className="bg-surface-subtle/60">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="space-y-1">
                <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" /> Warehouse Assets
                </span>
                <p className="text-2xl font-extrabold text-ink font-mono">
                  {stats.total_images.toLocaleString()}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" /> Active AI Engines
                </span>
                <p className="text-2xl font-extrabold text-ink font-mono">
                  {stats.online_workers} / {stats.total_workers}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Avg Render Time
                </span>
                <p className="text-2xl font-extrabold text-ink font-mono">
                  {stats.avg_gen_ms ? `${(stats.avg_gen_ms / 1000).toFixed(1)}s` : '—'}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" /> Categories Indexed
                </span>
                <p className="text-2xl font-extrabold text-ink font-mono">
                  {categories.length}
                </p>
              </div>
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}
