import test from 'node:test';
import assert from 'node:assert/strict';
import {
    isValidUuid,
    isValidEmail,
    validatePassword,
    sanitizePromptInput,
    detectImageTypeFromBuffer,
    parsePagination,
} from '../backend/src/utils/validation.js';
import { classifySubject, enrichPrompt } from '../backend/src/services/promptEnricher.js';

test('isValidUuid validates v4 UUIDs and rejects malformed strings', () => {
    assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
    assert.equal(isValidUuid('not-a-uuid'), false);
    assert.equal(isValidUuid(''), false);
    assert.equal(isValidUuid(null), false);
});

test('isValidEmail accepts standard emails and rejects invalid ones', () => {
    assert.equal(isValidEmail('user@example.com'), true);
    assert.equal(isValidEmail('admin+ops@smart-warehouse.io'), true);
    assert.equal(isValidEmail('invalid-email'), false);
    assert.equal(isValidEmail('user@'), false);
});

test('validatePassword enforces minimum length, letters, and digits', () => {
    assert.equal(validatePassword('StrongPass123'), null);
    assert.ok(validatePassword('short1'));
    assert.ok(validatePassword('onlyletters'));
    assert.ok(validatePassword('1234567890'));
});

test('sanitizePromptInput strips control characters and normalizes whitespace', () => {
    assert.equal(sanitizePromptInput('  cute\n\t  panda\x00  '), 'cute panda');
    assert.equal(sanitizePromptInput('a'.repeat(300), 50).length, 50);
});

test('detectImageTypeFromBuffer validates magic bytes for JPEG, PNG, and WebP', () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webpBuf = Buffer.from('RIFF1234WEBPxxxx', 'ascii');
    const textBuf = Buffer.from('not an image file at all', 'utf8');

    assert.deepEqual(detectImageTypeFromBuffer(jpegBuf), { ext: 'jpg', mime: 'image/jpeg' });
    assert.deepEqual(detectImageTypeFromBuffer(pngBuf), { ext: 'png', mime: 'image/png' });
    assert.deepEqual(detectImageTypeFromBuffer(webpBuf), { ext: 'webp', mime: 'image/webp' });
    assert.equal(detectImageTypeFromBuffer(textBuf), null);
});

test('parsePagination clamps bounds safely', () => {
    assert.deepEqual(parsePagination({ page: '0', page_size: '500' }, 50, 100), { page: 1, pageSize: 100 });
    assert.deepEqual(parsePagination({ page: '3', page_size: '25' }, 50, 100), { page: 3, pageSize: 25 });
    assert.deepEqual(parsePagination({}, 50, 100), { page: 1, pageSize: 50 });
});

test('classifySubject and enrichPrompt categorize and build clean prompts', () => {
    assert.equal(classifySubject('cute panda'), 'animals');
    assert.equal(classifySubject('cheese pizza'), 'food');
    assert.equal(classifySubject('planet saturn'), 'science');
    assert.equal(classifySubject('ancient pyramid'), 'architecture');

    const enriched = enrichPrompt('kiwi', 'dark shadow');
    assert.equal(enriched.category, 'food');
    assert.match(enriched.prompt, /plasticine clay/i);
    assert.match(enriched.negativePrompt, /dark shadow/i);
});
