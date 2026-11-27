import amqp from 'amqplib';
import { config } from '../config.js';

let connection = null;
let channel = null;
let isConnecting = false;

export async function initRabbitMQ() {
    if (channel) return channel;
    if (isConnecting) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        return channel;
    }
    isConnecting = true;
    try {
        console.log(`[RabbitMQ] Connecting to ${config.rabbitmqUrl}...`);
        connection = await amqp.connect(config.rabbitmqUrl);
        
        connection.on('error', (err) => {
            console.error('[RabbitMQ] Connection error:', err.message);
            channel = null;
            connection = null;
        });

        connection.on('close', () => {
            console.warn('[RabbitMQ] Connection closed. Reconnecting in 5s...');
            channel = null;
            connection = null;
            setTimeout(initRabbitMQ, 5000);
        });

        channel = await connection.createChannel();

        // 1. Dead Letter Exchange & Queue
        await channel.assertExchange('gen.dead.exchange', 'direct', { durable: true });
        await channel.assertQueue(config.queueDead, { durable: true });
        await channel.bindQueue(config.queueDead, 'gen.dead.exchange', 'dead');

        // 2. Main Priority Queue (maxPriority: 10)
        await channel.assertQueue(config.queueTasks, {
            durable: true,
            maxPriority: 10,
        });

        console.log(`[RabbitMQ] Successfully connected and declared '${config.queueTasks}' (priority queue)`);
        isConnecting = false;
        return channel;
    } catch (err) {
        isConnecting = false;
        console.error('[RabbitMQ] Init failed:', err.message);
        setTimeout(initRabbitMQ, 5000);
        return null;
    }
}

export async function publishTask(job) {
    try {
        const ch = await initRabbitMQ();
        if (!ch) {
            console.warn('[RabbitMQ] Cannot publish, queue channel not available. Job saved in DB.');
            return false;
        }

        const messageBuffer = Buffer.from(JSON.stringify(job));
        const priority = job.priority || 5;

        const sent = ch.sendToQueue(config.queueTasks, messageBuffer, {
            persistent: true,
            priority: Math.min(10, Math.max(1, priority)),
            headers: {
                'x-job-id': job.job_id,
                'x-task-id': job.task_id,
            }
        });

        console.log(`[RabbitMQ] Enqueued job ${job.job_id} (subject: "${job.subject}", priority: ${priority})`);
        return sent;
    } catch (err) {
        console.error('[RabbitMQ] Error publishing task:', err.message);
        return false;
    }
}

export async function getQueueMetrics() {
    try {
        const ch = await initRabbitMQ();
        if (!ch) return { messageCount: 0, consumerCount: 0 };
        const check = await ch.checkQueue(config.queueTasks);
        return {
            messageCount: check.messageCount,
            consumerCount: check.consumerCount,
        };
    } catch (err) {
        return { messageCount: 0, consumerCount: 0, error: err.message };
    }
}

