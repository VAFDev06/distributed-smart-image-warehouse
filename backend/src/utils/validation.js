const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidUuid(value) {
    return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function isValidEmail(email) {
    return typeof email === 'string' && email.length <= 255 && EMAIL_RE.test(email.trim().toLowerCase());
}

export function validatePassword(password) {
    if (typeof password !== 'string') return 'Password is required.';
    if (password.length < 8) return 'Password must be at least 8 characters long.';
    if (password.length > 128) return 'Password must be at most 128 characters.';
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return 'Password must include both letters and numbers.';
    }
    return null;
}

export function sanitizePromptInput(raw, maxLen = 200) {
    if (typeof raw !== 'string') return '';
    return raw
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

export function detectImageTypeFromBuffer(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return { ext: 'jpg', mime: 'image/jpeg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        return { ext: 'png', mime: 'image/png' };
    }
    // WebP: RIFF....WEBP
    if (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
        return { ext: 'webp', mime: 'image/webp' };
    }

    return null;
}

export function parsePagination(queryObj, defaultPageSize = 50, maxPageSize = 100) {
    const page = Math.max(1, parseInt(queryObj?.page || '1', 10) || 1);
    const rawSize = parseInt(queryObj?.page_size || queryObj?.limit || String(defaultPageSize), 10);
    const pageSize = Math.max(1, Math.min(maxPageSize, rawSize || defaultPageSize));
    return { page, pageSize };
}
