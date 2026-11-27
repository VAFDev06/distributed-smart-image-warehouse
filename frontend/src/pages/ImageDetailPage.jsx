import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Bookmark,
  Search,
  Copy,
  Check,
  Clock,
  Cpu,
  Maximize2,
  FolderPlus,
  Calendar,
  Hash,
  FileType,
  Sparkles,
} from 'lucide-react';
import {
  fetchImageById,
  saveImageToLibrary,
  unsaveImageFromLibrary,
  fetchCollections,
} from '../api/client';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { Dropdown, DropdownItem } from '../components/ui/Dropdown';
import { ImageCard } from '../components/gallery/ImageCard';
import { ErrorState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function ImageDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stageBg, setStageBg] = useState('neutral'); // neutral | dark | checker
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [collections, setCollections] = useState([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchImageById(id)
      .then((data) => {
        if (!active) return;
        setImage(data);
        setSaved(Boolean(data.is_saved));
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Asset not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchCollections()
      .then((res) => setCollections(res?.collections || []))
      .catch(() => {});
  }, [isAuthenticated]);

  const handleToggleSave = async () => {
    if (!isAuthenticated) {
      toast.info('Sign in to save assets to your personal library.');
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      if (saved) {
        await unsaveImageFromLibrary(image.id);
        setSaved(false);
        toast.info('Removed from your library.');
      } else {
        await saveImageToLibrary(image.id);
        setSaved(true);
        toast.success('Saved to your library.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not update library.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToCollection = async (collectionId, collectionName) => {
    try {
      await saveImageToLibrary(image.id, collectionId);
      setSaved(true);
      toast.success(`Added to "${collectionName}".`);
    } catch (err) {
      toast.error(err.message || 'Failed to add to collection.');
    }
  };

  const handleCopyPrompt = async () => {
    const text = image?.prompt || image?.subject || '';
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      toast.success('Prompt copied to clipboard.');
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      toast.error('Unable to access clipboard.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-36 bg-surface-subtle rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 aspect-square max-h-[540px] bg-surface-subtle rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-8 bg-surface-subtle rounded w-2/3" />
            <div className="h-24 bg-surface-subtle rounded-2xl" />
            <div className="h-48 bg-surface-subtle rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !image) {
    return (
      <ErrorState
        title="Asset not found"
        message={error || 'This asset may have been deleted or is private.'}
        onRetry={() => navigate('/explore')}
      />
    );
  }

  const displaySubject = (image.subject || '').replace(/\s*\[[0-9a-f]{6}\]$/i, '');
  const stageClass =
    stageBg === 'dark'
      ? 'bg-slate-950'
      : stageBg === 'checker'
      ? 'bg-checkerboard bg-surface-subtle'
      : 'bg-surface-subtle';

  return (
    <div className="space-y-12">
      {/* Breadcrumb Back */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/search?q=${encodeURIComponent(displaySubject)}`)}
          >
            <Search className="w-3.5 h-3.5" />
            Find Similar
          </Button>
          <Button
            variant="subtle"
            size="sm"
            onClick={() => navigate(`/studio?prompt=${encodeURIComponent(displaySubject)}`)}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Remix in Studio
          </Button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Image Stage */}
        <div className="lg:col-span-7 space-y-3">
          <div
            className={`relative rounded-2xl border border-line overflow-hidden flex items-center justify-center p-6 sm:p-10 min-h-[340px] sm:min-h-[460px] ${stageClass}`}
          >
            <img
              src={image.url || image.thumb_url}
              alt={image.name_en || displaySubject}
              className="max-h-[440px] w-auto max-w-full object-contain rounded-xl shadow-elevated"
            />

            {/* Stage Backdrop Controls */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1 p-1 rounded-xl bg-surface-elevated/90 backdrop-blur-sm border border-line text-[11px] font-semibold">
              {[
                { key: 'neutral', label: 'Studio' },
                { key: 'dark', label: 'Dark' },
                { key: 'checker', label: 'Grid' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStageBg(opt.key)}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    stageBg === opt.key ? 'bg-brand-600 text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Metadata & Actions Column */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="brand" className="capitalize">
                {image.category || 'general'}
              </Badge>
              <Badge tone="neutral" className="uppercase font-mono">
                {image.ext || 'jpg'}
              </Badge>
              <Badge tone="neutral" className="capitalize">
                {image.source || 'warehouse'}
              </Badge>
            </div>
            <h1 className="text-2xl font-extrabold text-ink capitalize tracking-tight">
              {displaySubject || image.name_en}
            </h1>
            <p className="text-xs font-mono text-ink-muted break-all">{image.name_en}</p>
            {image.description && (
              <p className="text-sm text-ink-secondary leading-relaxed pt-1">{image.description}</p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <a
              href={image.url}
              download={image.name_en || `${displaySubject}.${image.ext || 'jpg'}`}
              className="flex-1 min-w-[140px] h-10 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-soft transition-colors"
            >
              <Download className="w-4 h-4" />
              Download
            </a>

            <Button
              variant={saved ? 'subtle' : 'secondary'}
              size="md"
              loading={saving}
              onClick={handleToggleSave}
              className="h-10"
            >
              <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
              {saved ? 'Saved' : 'Save'}
            </Button>

            {isAuthenticated && collections.length > 0 && (
              <Dropdown
                trigger={
                  <Button variant="secondary" size="icon" className="h-10 w-10" title="Add to collection">
                    <FolderPlus className="w-4 h-4" />
                  </Button>
                }
              >
                <div className="px-3.5 py-2 border-b border-line text-xs font-semibold text-ink-muted">
                  Save to Collection
                </div>
                {collections.map((col) => (
                  <DropdownItem key={col.id} onClick={() => handleSaveToCollection(col.id, col.name)}>
                    {col.name}
                  </DropdownItem>
                ))}
              </Dropdown>
            )}
          </div>

          {/* Technical Metadata Card */}
          <Card padded={false} className="divide-y divide-line overflow-hidden text-sm">
            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <span className="text-ink-muted inline-flex items-center gap-2">
                <Cpu className="w-4 h-4" /> AI Model
              </span>
              <span className="font-medium text-ink text-right truncate max-w-[220px]" title={image.model_id}>
                {image.model_id || 'Standard Diffusion'}
              </span>
            </div>

            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <span className="text-ink-muted inline-flex items-center gap-2">
                <Maximize2 className="w-4 h-4" /> Dimensions
              </span>
              <span className="font-mono text-ink">
                {image.width || 256} &times; {image.height || 256} px
              </span>
            </div>

            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <span className="text-ink-muted inline-flex items-center gap-2">
                <FileType className="w-4 h-4" /> Format
              </span>
              <span className="font-mono uppercase text-ink">{image.ext || 'jpg'}</span>
            </div>

            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <span className="text-ink-muted inline-flex items-center gap-2">
                <Clock className="w-4 h-4" /> Render Time
              </span>
              <span className="font-mono text-ink">
                {image.gen_ms ? `${(image.gen_ms / 1000).toFixed(2)}s (${image.gen_ms} ms)` : 'Direct upload'}
              </span>
            </div>

            {image.seed && (
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-ink-muted inline-flex items-center gap-2">
                  <Hash className="w-4 h-4" /> Seed
                </span>
                <span className="font-mono text-ink">{image.seed}</span>
              </div>
            )}

            <div className="px-5 py-3 flex items-center justify-between gap-4">
              <span className="text-ink-muted inline-flex items-center gap-2">
                <Calendar className="w-4 h-4" /> Created
              </span>
              <span className="text-ink text-right">
                {image.created_at ? new Date(image.created_at).toLocaleString() : '—'}
              </span>
            </div>
          </Card>

          {/* Prompt Details */}
          {image.prompt && (
            <Card className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Generation Prompt
                </span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 inline-flex items-center gap-1 hover:underline"
                >
                  {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPrompt ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-xs font-mono text-ink-secondary leading-relaxed break-words">
                {image.prompt}
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Related / Visually Similar Images */}
      {Array.isArray(image.related_images) && image.related_images.length > 0 && (
        <section className="space-y-4 pt-6 border-t border-line">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-ink">Related &amp; Visually Similar Assets</h2>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Discovered via CLIP vector cosine similarity in PostgreSQL pgvector.
              </p>
            </div>
            <Link
              to={`/search?q=${encodeURIComponent(displaySubject)}`}
              className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              More like this
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5">
            {image.related_images.map((rel) => (
              <ImageCard key={rel.id} image={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
