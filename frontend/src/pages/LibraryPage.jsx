import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderHeart,
  Upload,
  FolderPlus,
  Trash2,
  Search,
  CheckSquare,
  Square,
  Folder,
  Lock,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import {
  fetchLibraryImages,
  fetchCollections,
  createCollection,
  deleteCollection,
  uploadLibraryImage,
  deleteLibraryImage,
  bulkDeleteLibraryImages,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input, Textarea, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Card } from '../components/ui/Card';
import { ImageCard } from '../components/gallery/ImageCard';
import { Pagination } from '../components/gallery/Pagination';
import { ImageGridSkeleton } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';

export function LibraryPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [images, setImages] = useState([]);
  const [collections, setCollections] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [filter, setFilter] = useState('all'); // all | saved | uploads | generated
  const [activeCollection, setActiveCollection] = useState('');
  const [sort, setSort] = useState('newest');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Bulk selection state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadSubject, setUploadSubject] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadPublic, setUploadPublic] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Create collection modal state
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);

  const loadLibrary = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const [libRes, colRes] = await Promise.all([
        fetchLibraryImages({
          q: searchText,
          filter,
          collectionId: activeCollection,
          sort,
          page,
          pageSize: 30,
        }),
        fetchCollections(),
      ]);
      setImages(libRes.items || []);
      setTotal(libRes.total || 0);
      setTotalPages(libRes.total_pages || 1);
      setCollections(colRes.collections || []);
    } catch (err) {
      setError(err.message || 'Failed to load your library.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, searchText, filter, activeCollection, sort, page]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      loadLibrary();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, loadLibrary]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setDeleting(true);
    try {
      const res = await bulkDeleteLibraryImages(ids);
      toast.success(`Removed ${res.deleted_count} ${res.deleted_count === 1 ? 'asset' : 'assets'} from your library.`);
      setSelectedIds(new Set());
      setSelectMode(false);
      setConfirmDeleteOpen(false);
      loadLibrary();
    } catch (err) {
      toast.error(err.message || 'Failed to delete selected assets.');
    } finally {
      setDeleting(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (uploadFile.size > 5 * 1024 * 1024) {
      toast.error('Image exceeds the 5 MB upload limit.');
      return;
    }
    if (!uploadSubject.trim()) {
      toast.error('Please enter a title or subject for the image.');
      return;
    }

    setUploading(true);
    try {
      await uploadLibraryImage({
        file: uploadFile,
        subject: uploadSubject.trim(),
        description: uploadDesc.trim(),
        is_public: uploadPublic,
      });
      toast.success('Asset uploaded and indexed in your library.');
      setUploadOpen(false);
      setUploadFile(null);
      setUploadSubject('');
      setUploadDesc('');
      setUploadPublic(false);
      loadLibrary();
    } catch (err) {
      toast.error(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCollection = async (e) => {
    e.preventDefault();
    if (colName.trim().length < 2) {
      toast.error('Collection name must be at least 2 characters.');
      return;
    }
    setCreatingCol(true);
    try {
      await createCollection({ name: colName.trim(), description: colDesc.trim() });
      toast.success(`Collection "${colName.trim()}" created.`);
      setColName('');
      setColDesc('');
      setCollectionOpen(false);
      loadLibrary();
    } catch (err) {
      toast.error(err.message || 'Could not create collection.');
    } finally {
      setCreatingCol(false);
    }
  };

  const handleDeleteCollection = async (col) => {
    try {
      await deleteCollection(col.id);
      if (activeCollection === col.id) setActiveCollection('');
      toast.info(`Collection "${col.name}" removed.`);
      loadLibrary();
    } catch (err) {
      toast.error(err.message || 'Could not delete collection.');
    }
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          icon={<Lock className="w-6 h-6" />}
          title="Sign in to access My Library"
          description="Save favorite warehouse images, upload your own private or public assets, organize collections, and manage your generated renders securely."
          action={
            <div className="flex items-center gap-3 justify-center">
              <Button onClick={() => navigate('/login')}>Sign in</Button>
              <Button variant="secondary" onClick={() => navigate('/register')}>
                Create account
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">My Library</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Manage your saved warehouse assets, personal uploads, and curated collections.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" size="sm" onClick={() => setCollectionOpen(true)}>
            <FolderPlus className="w-4 h-4" />
            New Collection
          </Button>
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Upload className="w-4 h-4" />
            Upload Asset
          </Button>
        </div>
      </div>

      {/* Layout: Collections Sidebar + Asset Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Filters & Collections */}
        <aside className="lg:col-span-3 space-y-5">
          <Card padded={false} className="p-2 space-y-1">
            {[
              { id: 'all', label: 'All My Assets', icon: FolderHeart },
              { id: 'saved', label: 'Saved from Warehouse', icon: ImageIcon },
              { id: 'uploads', label: 'My Uploads', icon: Upload },
              { id: 'generated', label: 'My Studio Renders', icon: Sparkles },
            ].map((item) => {
              const Icon = item.icon;
              const active = filter === item.id && !activeCollection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFilter(item.id);
                    setActiveCollection('');
                    setPage(1);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </Card>

          <Card padded={false} className="p-3 space-y-2">
            <div className="flex items-center justify-between px-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">Collections</span>
              <button
                type="button"
                onClick={() => setCollectionOpen(true)}
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                + Add
              </button>
            </div>

            {collections.length === 0 ? (
              <p className="text-xs text-ink-muted px-1.5 py-2">
                No collections yet. Create folders to organize saved visuals.
              </p>
            ) : (
              <div className="space-y-1">
                {collections.map((col) => {
                  const active = activeCollection === col.id;
                  return (
                    <div
                      key={col.id}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-sm transition-colors ${
                        active
                          ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold'
                          : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCollection(col.id);
                          setFilter('all');
                          setPage(1);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <Folder className="w-4 h-4 shrink-0" />
                        <span className="truncate">{col.name}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs font-mono text-ink-muted">{col.item_count}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteCollection(col)}
                          title="Delete collection"
                          aria-label={`Delete collection ${col.name}`}
                          className="p-1 opacity-0 group-hover:opacity-100 text-ink-muted hover:text-rose-600 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </aside>

        {/* Main Asset Area */}
        <div className="lg:col-span-9 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage(1);
                }}
                placeholder="Search my library..."
                className="w-full h-10 pl-10 pr-3 rounded-xl bg-surface-elevated border border-line focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 focus:outline-none text-sm text-ink placeholder:text-ink-muted"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="w-36">
                <Select aria-label="Sort library" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="newest">Newest added</option>
                  <option value="oldest">Oldest added</option>
                  <option value="name">Name (A–Z)</option>
                </Select>
              </div>

              <Button
                variant={selectMode ? 'subtle' : 'secondary'}
                size="sm"
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds(new Set());
                }}
                className="h-10"
              >
                {selectMode ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                {selectMode ? 'Cancel Select' : 'Select'}
              </Button>

              {selectMode && selectedIds.size > 0 && (
                <Button variant="danger" size="sm" onClick={() => setConfirmDeleteOpen(true)} className="h-10">
                  <Trash2 className="w-4 h-4" />
                  Remove ({selectedIds.size})
                </Button>
              )}
            </div>
          </div>

          {/* Content Grid */}
          {loading ? (
            <ImageGridSkeleton count={8} />
          ) : error ? (
            <ErrorState title="Could not load library" message={error} onRetry={loadLibrary} />
          ) : images.length === 0 ? (
            <EmptyState
              icon={<FolderHeart className="w-6 h-6" />}
              title="No assets here yet"
              description="Upload your own images or click the bookmark button on any warehouse asset to save it into your library."
              action={
                <div className="flex items-center gap-2.5 justify-center">
                  <Button onClick={() => setUploadOpen(true)}>
                    <Upload className="w-4 h-4" /> Upload Asset
                  </Button>
                  <Button variant="secondary" onClick={() => navigate('/explore')}>
                    Explore Warehouse
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.map((img) => (
                <ImageCard
                  key={img.id}
                  image={img}
                  selectable={selectMode}
                  selected={selectedIds.has(img.id)}
                  onToggleSelect={toggleSelect}
                  onSavedChange={(_, isNowSaved) => {
                    if (!isNowSaved) loadLibrary();
                  }}
                />
              ))}
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={total}
            isLoading={loading}
            onPageChange={setPage}
          />
        </div>
      </div>

      {/* Upload Asset Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Image Asset"
        subtitle="Supported formats: JPG, PNG, WebP (up to 5 MB). Indexed automatically with CLIP."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink-secondary">Image File</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setUploadFile(f);
                if (f && !uploadSubject) {
                  setUploadSubject(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
                }
              }}
              className="block w-full text-sm text-ink-secondary file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-50 dark:file:bg-brand-500/15 file:text-brand-700 dark:file:text-brand-300 hover:file:bg-brand-100 cursor-pointer"
            />
          </div>

          <Input
            label="Asset Title / Subject"
            value={uploadSubject}
            onChange={(e) => setUploadSubject(e.target.value)}
            placeholder="e.g. minimalist ceramic mug"
            required
          />

          <Textarea
            label="Description (optional)"
            rows={2}
            value={uploadDesc}
            onChange={(e) => setUploadDesc(e.target.value)}
            placeholder="Add context to improve semantic searchability..."
          />

          <label className="flex items-center gap-2.5 text-sm text-ink-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={uploadPublic}
              onChange={(e) => setUploadPublic(e.target.checked)}
              className="rounded border-line-strong text-brand-600 focus:ring-brand-500"
            />
            <span>Make visible in the public Explore gallery (private by default)</span>
          </label>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={uploading}>
              <Upload className="w-4 h-4" />
              Upload
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Collection Modal */}
      <Modal
        open={collectionOpen}
        onClose={() => setCollectionOpen(false)}
        title="Create Collection"
        subtitle="Group saved or uploaded assets into a dedicated folder."
      >
        <form onSubmit={handleCreateCollection} className="space-y-4">
          <Input
            label="Collection Name"
            value={colName}
            onChange={(e) => setColName(e.target.value)}
            placeholder="e.g. Product Concepts, Editorial Illustrations"
            required
          />
          <Textarea
            label="Description (optional)"
            rows={2}
            value={colDesc}
            onChange={(e) => setColDesc(e.target.value)}
            placeholder="Notes about this collection..."
          />
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCollectionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingCol}>
              Create Collection
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Delete Confirmation Modal */}
      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Confirm Removal"
        subtitle={`Are you sure you want to remove ${selectedIds.size} selected ${
          selectedIds.size === 1 ? 'asset' : 'assets'
        }?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleBulkDelete}>
              Confirm Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary">
          Uploaded assets that you own will be permanently deleted from object storage. Saved warehouse assets will be
          removed from your personal library.
        </p>
      </Modal>
    </div>
  );
}
