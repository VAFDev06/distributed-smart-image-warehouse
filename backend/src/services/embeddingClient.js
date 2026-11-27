import crypto from 'crypto';
import { config } from '../config.js';

/**
 * Sinh vector dự phòng 512 chiều chuẩn hóa (Fallback embedding)
 * Đảm bảo các phép toán vector và pgvector luôn chạy được ngay cả khi dịch vụ CLIP chưa bật.
 */
function generateFallbackVector(text) {
    const dim = 512;
    const vec = new Float32Array(dim);
    let hash = crypto.createHash('sha256').update(text.toLowerCase().trim()).digest();
    
    for (let i = 0; i < dim; i++) {
        const byte = hash[i % hash.length];
        const val = (byte / 127.5) - 1.0;
        vec[i] = val;
    }

    // Chuẩn hóa vector L2
    let norm = 0;
    for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) {
        for (let i = 0; i < dim; i++) vec[i] /= norm;
    }

    return Array.from(vec);
}

export async function getTextEmbedding(text) {
    if (!text || typeof text !== 'string') return generateFallbackVector('empty');
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);

        const res = await fetch(`${config.clipServiceUrl}/embed/text`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.embedding) && data.embedding.length === 512) {
                return data.embedding;
            }
        }
    } catch (_) {
        // Fallback gracefully
    }
    return generateFallbackVector(text);
}

export async function getImageEmbedding(imageUrlOrBase64) {
    try {
        const res = await fetch(`${config.clipServiceUrl}/embed/image`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageUrlOrBase64 }),
        });
        if (res.ok) {
            const data = await res.json();
            return data.embedding;
        }
    } catch (_) {}
    return generateFallbackVector('image-fallback');
}

