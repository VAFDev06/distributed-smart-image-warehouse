// Smart Image Warehouse — Automated Background Topic Planner
// Continuously enriches the warehouse catalog with curated encyclopedia subjects while keeping queue depth bounded.

const CATALOG = {
    animals: [
        'dog', 'cat', 'eagle', 'shark', 'butterfly', 'elephant', 'lion', 'panda',
        'dolphin', 'penguin', 'rabbit', 'tiger', 'owl', 'fox', 'whale', 'koala',
        'kangaroo', 'giraffe', 'zebra', 'bear', 'horse', 'wolf', 'turtle', 'duck',
    ],
    nature: [
        'rose', 'oak tree', 'cactus', 'mushroom', 'maple leaf', 'sunflower',
        'bamboo', 'lotus', 'tulip', 'pine tree', 'cherry blossom', 'fern', 'dandelion',
    ],
    objects: [
        'hat', 'chair', 'hammer', 'umbrella', 'key', 'lamp', 'clock', 'camera',
        'book', 'scissors', 'backpack', 'flashlight', 'telephone', 'cup', 'mirror',
    ],
    vehicles: [
        'bicycle', 'bus', 'airplane', 'sailboat', 'train', 'helicopter',
        'submarine', 'motorcycle', 'truck', 'hot air balloon', 'canoe', 'scooter',
    ],
    food: [
        'apple', 'bread', 'pizza', 'coffee cup', 'cheese', 'sushi', 'burger',
        'ice cream', 'banana', 'watermelon', 'donut', 'cupcake', 'croissant',
    ],
    science: [
        'planet saturn', 'atom model', 'volcano', 'comet', 'telescope', 'crystal',
        'magnet', 'rocket', 'galaxy', 'solar system', 'meteor', 'microscope',
    ],
    architecture: [
        'pyramid', 'lighthouse', 'castle', 'bridge', 'windmill', 'colosseum',
        'pagoda', 'eiffel tower', 'igloo', 'monument',
    ],
    instruments: [
        'guitar', 'violin', 'drum', 'soccer ball', 'tennis racket', 'piano',
        'flute', 'basketball', 'trumpet', 'saxophone',
    ],
};

const ATTRIBUTES = [
    'black', 'white', 'red', 'blue', 'green', 'yellow', 'brown', 'orange',
    'purple', 'wooden', 'metal', 'cute', 'small', 'baby', 'golden',
];

let isRunning = true;

process.on('SIGINT', () => {
    isRunning = false;
});
process.on('SIGTERM', () => {
    isRunning = false;
});

function getRandomSubject() {
    const categories = Object.keys(CATALOG);
    const cat = categories[Math.floor(Math.random() * categories.length)];
    const noun = CATALOG[cat][Math.floor(Math.random() * CATALOG[cat].length)];

    if (Math.random() < 0.7 && !noun.includes(' ')) {
        const attr = ATTRIBUTES[Math.floor(Math.random() * ATTRIBUTES.length)];
        return `${attr} ${noun}`;
    }
    return noun;
}

async function checkQueueAndEnqueue(backendUrl, token, maxQueueDepth) {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const healthRes = await fetch(`${backendUrl}/healthz`, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!healthRes.ok) return;
        const health = await healthRes.json();
        const pendingCount = health.queue?.messageCount || 0;

        // Keep background queue bounded so interactive user tasks remain fast
        if (pendingCount >= maxQueueDepth) {
            return;
        }

        const subject = getRandomSubject();
        const enqueueRes = await fetch(`${backendUrl}/internal/v1/planner/enqueue`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ subject }),
        });

        if (enqueueRes.ok) {
            const data = await enqueueRes.json();
            console.log(
                JSON.stringify({
                    ts: new Date().toISOString(),
                    level: 'info',
                    module: 'planner',
                    event: 'topic_enqueued',
                    subject,
                    jobs_created: data.count || 0,
                    queue_before: pendingCount,
                })
            );
        }
    } catch (err) {
        console.warn(`[Planner] Poll skipped: ${err.message}`);
    }
}

async function startPlanner() {
    const backendUrl = (process.env.BACKEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    const token = process.env.INTERNAL_TOKEN || process.env.INTERNAL_API_TOKEN || '';
    const maxQueueDepth = parseInt(process.env.PLANNER_MAX_QUEUE || '20', 10);
    const intervalMs = parseInt(process.env.PLANNER_INTERVAL_MS || '10000', 10);

    console.log(`[Planner] Smart Image Warehouse background topic planner started (target: ${backendUrl})`);

    while (isRunning) {
        await checkQueueAndEnqueue(backendUrl, token, maxQueueDepth);
        const jitter = Math.floor(Math.random() * 4000);
        await new Promise((resolve) => setTimeout(resolve, intervalMs + jitter));
    }
}

startPlanner();
