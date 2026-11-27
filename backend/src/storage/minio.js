import * as Minio from 'minio';
import { config } from '../config.js';

export const minioClient = new Minio.Client({
    endPoint: config.minio.endPoint,
    port: config.minio.port,
    useSSL: config.minio.useSSL,
    accessKey: config.minio.accessKey,
    secretKey: config.minio.secretKey,
});

export async function initMinIO() {
    try {
        const buckets = [config.minio.bucketImages, config.minio.bucketThumbs];
        for (const bucket of buckets) {
            const exists = await minioClient.bucketExists(bucket).catch(() => false);
            if (!exists) {
                await minioClient.makeBucket(bucket, 'us-east-1');
                console.log(`[MinIO] Created bucket: ${bucket}`);
                
                // Set public read-only policy for easy media access
                const policy = {
                    Version: '2012-10-17',
                    Statement: [
                        {
                            Effect: 'Allow',
                            Principal: '*',
                            Action: ['s3:GetObject'],
                            Resource: [`arn:aws:s3:::${bucket}/*`],
                        },
                    ],
                };
                await minioClient.setBucketPolicy(bucket, JSON.stringify(policy));
                console.log(`[MinIO] Set public read policy for ${bucket}`);
            }
        }
        console.log('[MinIO] Connected and buckets initialized.');
    } catch (err) {
        console.warn('[MinIO] Warning during init:', err.message);
    }
}

/**
 * Tạo URL ký sẵn (Presigned URL) cho Worker tải ảnh lên
 */
export async function getPresignedUploadUrl(bucket, objectKey, expirySeconds = 900) {
    try {
        return await minioClient.presignedPutObject(bucket, objectKey, expirySeconds);
    } catch (err) {
        console.error('[MinIO] Error creating presigned URL:', err.message);
        throw err;
    }
}

/**
 * Lấy URL công khai của ảnh
 */
export function getPublicUrl(bucket, objectKey) {
    return `${config.minio.publicBaseUrl}/${bucket}/${objectKey}`;
}

/**
 * Upload buffer trực tiếp (cho seeding hoặc kiểm thử)
 */
export async function uploadBuffer(bucket, objectKey, buffer, contentType = 'image/jpeg') {
    try {
        await minioClient.putObject(bucket, objectKey, buffer, buffer.length, {
            'Content-Type': contentType,
        });
        return getPublicUrl(bucket, objectKey);
    } catch (err) {
        console.error('[MinIO] uploadBuffer error:', err.message);
        throw err;
    }
}

