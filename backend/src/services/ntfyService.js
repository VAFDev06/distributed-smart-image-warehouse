import { config } from '../config.js';
import { logEvent } from '../utils/logger.js';

export async function sendNtfyLog(event, data = {}) {
    logEvent('info', 'events', event, data);

    if (!config.ntfyUrl) return;

    try {
        const title = `[Smart Image Warehouse] ${event}`;
        const message = data.name
            ? `New asset created: ${data.name} (Engine ${data.ai_code || 'N/A'}, ${data.gen_ms || 0}ms)`
            : JSON.stringify(data);

        await fetch(`${config.ntfyUrl}/${config.ntfyTopicLog}`, {
            method: 'POST',
            body: message,
            headers: {
                Title: title,
                Priority: 'default',
                Tags: 'art,sparkles',
            },
        }).catch(() => {});
    } catch {
        // Non-blocking notification
    }
}

export async function sendNtfyAlert(level, title, message, tags = 'warning') {
    logEvent(level === 'critical' ? 'error' : 'warn', 'alerts', `${title}: ${message}`);

    if (!config.ntfyUrl) return;

    try {
        await fetch(`${config.ntfyUrl}/${config.ntfyTopicAlert}`, {
            method: 'POST',
            body: message,
            headers: {
                Title: `[Alert] ${title}`,
                Priority: level === 'critical' ? 'urgent' : 'high',
                Tags: tags,
            },
        }).catch(() => {});
    } catch {
        // Non-blocking notification
    }
}
