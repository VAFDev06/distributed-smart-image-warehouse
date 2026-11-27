import express from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/security.js';
import {
    getUserLibrary,
    saveImageToLibrary,
    unsaveImageFromLibrary,
    uploadUserImage,
    deleteUserLibraryItem,
    bulkDeleteLibraryItems,
    listCollections,
    createCollection,
    deleteCollection,
} from '../services/libraryService.js';
import { isValidUuid, parsePagination } from '../utils/validation.js';

export const libraryApiRouter = express.Router();

libraryApiRouter.use(requireAuth);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: config.maxUploadBytes,
        files: 1,
    },
});

const uploadLimiter = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: 20,
    keyPrefix: 'upload',
});

libraryApiRouter.get('/images', async (req, res, next) => {
    try {
        const { page, pageSize } = parsePagination(req.query, 30, 100);
        const collectionId = req.query.collection_id && isValidUuid(req.query.collection_id)
            ? req.query.collection_id
            : null;

        const data = await getUserLibrary(req.user.id, {
            q: req.query.q || '',
            filter: req.query.filter || 'all',
            collectionId,
            sort: req.query.sort || 'newest',
            page,
            pageSize,
        });
        res.json(data);
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.post('/save/:imageId', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.imageId)) {
            return res.status(400).json({ error: 'Invalid image identifier.' });
        }
        const collectionId = req.body?.collection_id || null;
        if (collectionId && !isValidUuid(collectionId)) {
            return res.status(400).json({ error: 'Invalid collection identifier.' });
        }
        const result = await saveImageToLibrary(req.user.id, req.params.imageId, collectionId);
        res.json(result);
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.delete('/save/:imageId', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.imageId)) {
            return res.status(400).json({ error: 'Invalid image identifier.' });
        }
        const result = await unsaveImageFromLibrary(req.user.id, req.params.imageId);
        res.json(result);
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.post('/upload', uploadLimiter, upload.single('file'), async (req, res, next) => {
    try {
        const asset = await uploadUserImage(req.user.id, req.file, {
            subject: req.body?.subject,
            description: req.body?.description,
            category: req.body?.category,
            isPublic: req.body?.is_public === 'true' || req.body?.is_public === true,
        });
        res.status(201).json({ image: asset });
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.post('/images/bulk-delete', async (req, res, next) => {
    try {
        const ids = Array.isArray(req.body?.image_ids)
            ? req.body.image_ids.filter((id) => isValidUuid(id))
            : [];
        if (ids.length === 0) {
            return res.status(400).json({ error: 'No valid image identifiers provided.' });
        }
        const results = await bulkDeleteLibraryItems(req.user.id, ids, req.user.role === 'admin');
        res.json({ results, deleted_count: results.filter((r) => r.deleted).length });
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.delete('/images/:id', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid image identifier.' });
        }
        const result = await deleteUserLibraryItem(req.user.id, req.params.id, req.user.role === 'admin');
        res.json(result);
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.get('/collections', async (req, res, next) => {
    try {
        const collections = await listCollections(req.user.id);
        res.json({ collections });
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.post('/collections', async (req, res, next) => {
    try {
        const collection = await createCollection(req.user.id, req.body || {});
        res.status(201).json({ collection });
    } catch (err) {
        next(err);
    }
});

libraryApiRouter.delete('/collections/:id', async (req, res, next) => {
    try {
        if (!isValidUuid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid collection identifier.' });
        }
        const result = await deleteCollection(req.user.id, req.params.id);
        res.json(result);
    } catch (err) {
        next(err);
    }
});
