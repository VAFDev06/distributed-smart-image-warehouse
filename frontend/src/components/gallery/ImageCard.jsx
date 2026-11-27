import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Download, Sparkles, Check, Clock, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { saveImageToLibrary, unsaveImageFromLibrary } from '../../api/client';

const FALLBACK_SVG = (label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
      <rect width="256" height="256" fill="#eef2ff"/>
      <rect x="76" y="64" width="104" height="104" rx="20" fill="#c7d2fe"/>
      <circle cx="128" cy="116" r="24" fill="#6366f1"/>
      <text x="128" y="206" font-family="sans-serif" font-size="12" font-weight="600" fill="#475569" text-anchor="middle">${(
        label || 'Asset'
      ).slice(0, 24)}</text>
    </svg>`
  )}`;

export function ImageCard({
  image,
  isNew = false,
  selectable = false,
  selected = false,
  onToggleSelect = null,
  onSavedChange = null,
  compact = false,
}) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [saved, setSaved] = useState(Boolean(image.is_saved));
  const [saving, setSaving] = useState(false);

  const displayTitle = image.subject
    ? image.subject.replace(/\s*\[[0-9a-f]{6}\]$/i, '')
    : image.name_en || 'Untitled Asset';

  const handleToggleSave = async (e) => {
    e.preventDefault();
    e.stopPropagation();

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
        onSavedChange?.(image.id, false);
        toast.info('Removed from your library.');
      } else {
        await saveImageToLibrary(image.id);
        setSaved(true);
        onSavedChange?.(image.id, true);
        toast.success('Saved to your library.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not update saved state.');
    } finally {
      setSaving(false);
    }
  };

  const handleFindSimilar = (e) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/search?q=${encodeURIComponent(displayTitle)}`);
  };

  return (
    <article
      className={`group relative bg-surface-elevated rounded-2xl border overflow-hidden transition-all duration-200 flex flex-col ${
        selected
          ? 'border-brand-500 ring-2 ring-brand-500/30 shadow-card'
          : isNew
          ? 'border-amber-400 ring-2 ring-amber-400/20 shadow-card'
          : 'border-line hover:border-line-strong hover:shadow-card'
      }`}
    >
      {/* Image Stage */}
      <Link
        to={`/images/${image.id}`}
        onClick={(e) => {
          if (selectable && onToggleSelect) {
            e.preventDefault();
            onToggleSelect(image.id);
          }
        }}
        className="relative aspect-square w-full bg-surface-subtle overflow-hidden block"
      >
        <img
          src={image.thumb_url || image.url}
          alt={image.name_en || displayTitle}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_SVG(displayTitle);
          }}
        />

        {/* Top-left badges */}
        <div className="absolute top-2.5 left-2.5 z-10 flex flex-col gap-1 items-start">
          {selectable && (
            <span
              className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-colors ${
                selected
                  ? 'bg-brand-600 border-brand-600 text-white'
                  : 'bg-surface-elevated/90 border-line-strong text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
            </span>
          )}
          {isNew && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-amber-500 text-white rounded-full shadow-soft">
              <Sparkles className="w-2.5 h-2.5" /> New
            </span>
          )}
          {image.is_closest && typeof image.clip_score === 'number' && (
            <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-900/75 text-white rounded-full backdrop-blur-sm">
              {Math.max(1, Math.round(image.clip_score * 100))}% match
            </span>
          )}
        </div>

        {/* Hover Quick Actions Scrim */}
        {!selectable && (
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 flex items-end justify-between p-2.5">
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase font-semibold bg-slate-950/60 text-white rounded-md backdrop-blur-sm">
              {image.ext || 'jpg'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleFindSimilar}
                title="Find similar assets"
                aria-label="Find similar assets"
                className="w-8 h-8 rounded-lg bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-soft transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleSave}
                disabled={saving}
                title={saved ? 'Remove from library' : 'Save to library'}
                aria-label={saved ? 'Remove from library' : 'Save to library'}
                className={`w-8 h-8 rounded-lg flex items-center justify-center shadow-soft transition-colors ${
                  saved
                    ? 'bg-brand-600 text-white hover:bg-brand-700'
                    : 'bg-white/90 hover:bg-white text-slate-800'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
              </button>
              <a
                href={image.url}
                download={image.name_en || `${displayTitle}.${image.ext || 'jpg'}`}
                onClick={(e) => e.stopPropagation()}
                title="Download original"
                aria-label="Download original"
                className="w-8 h-8 rounded-lg bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-soft transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </Link>

      {/* Card Footer */}
      {!compact && (
        <div className="p-3 flex flex-col justify-between gap-1.5 flex-1">
          <Link to={`/images/${image.id}`} className="block min-w-0">
            <h3
              className="text-xs sm:text-sm font-semibold text-ink capitalize truncate group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors"
              title={image.name_en || displayTitle}
            >
              {displayTitle}
            </h3>
          </Link>

          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
            <span className="capitalize truncate">{image.category || 'general'}</span>
            <span className="inline-flex items-center gap-1 font-mono shrink-0">
              {image.gen_ms ? (
                <>
                  <Clock className="w-3 h-3" />
                  {(image.gen_ms / 1000).toFixed(1)}s
                </>
              ) : (
                <span className="uppercase">{image.ext || 'jpg'}</span>
              )}
            </span>
          </div>
        </div>
      )}
    </article>
  );
}
