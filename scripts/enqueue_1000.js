// Batch enqueuer for 1000 distinct warehouse catalog topics
import { query } from '../backend/src/db/index.js';
import { publishTask, initRabbitMQ } from '../backend/src/queue/rabbitmq.js';
import { enrichPrompt } from '../backend/src/services/promptEnricher.js';

const COLORS = [
  'red', 'blue', 'green', 'yellow', 'black', 'white', 'purple', 'orange', 'pink', 'brown',
  'golden', 'silver', 'crystal', 'wooden', 'vintage', 'cute', 'baby', 'wild', 'ancient', 'royal',
  'emerald', 'ruby', 'sapphire', 'bronze', 'marble', 'neon', 'sweet', 'fresh', 'cosmic', 'miniature',
];

const NOUNS = [
  'dog', 'puppy', 'cat', 'kitten', 'panda', 'red panda', 'lion', 'tiger', 'brown bear', 'polar bear',
  'elephant', 'giraffe', 'zebra', 'gray wolf', 'red fox', 'rabbit', 'deer', 'horse', 'monkey', 'gorilla',
  'koala', 'kangaroo', 'otter', 'hedgehog', 'raccoon', 'sloth', 'camel', 'llama', 'sheep', 'goat',
  'pig', 'dolphin', 'blue whale', 'killer whale', 'shark', 'sea turtle', 'octopus', 'seahorse', 'penguin',
  'flamingo', 'golden eagle', 'owl', 'parrot', 'peacock', 'swan', 'duck', 'butterfly', 'honey bee', 'tree frog',
  'dinosaur', 'apple', 'banana', 'orange', 'strawberry', 'watermelon', 'pineapple', 'mango', 'cherry', 'lemon',
  'avocado', 'carrot', 'pumpkin', 'mushroom', 'cheese pizza', 'burger', 'sushi roll', 'croissant', 'donut',
  'cupcake', 'ice cream cone', 'coffee cup', 'teapot', 'birthday cake', 'hat', 'wooden chair', 'desk lamp',
  'alarm clock', 'vintage camera', 'book', 'golden key', 'umbrella', 'backpack', 'hammer', 'mirror', 'telescope',
  'microscope', 'compass', 'hourglass', 'guitar', 'violin', 'grand piano', 'drum set', 'trumpet', 'saxophone',
  'crown', 'sword', 'lantern', 'trophy cup', 'headphones', 'globe', 'sports car', 'vintage car', 'bicycle',
  'motorcycle', 'scooter', 'bus', 'train', 'airplane', 'helicopter', 'hot air balloon', 'rocket', 'submarine',
  'sailboat', 'rose', 'sunflower', 'tulip', 'lotus flower', 'cactus', 'oak tree', 'bonsai tree', 'planet saturn',
  'planet earth', 'full moon', 'comet', 'spiral galaxy', 'volcano', 'snow mountain', 'waterfall', 'ancient castle',
  'pyramid', 'sea lighthouse', 'windmill', 'stone bridge', 'pagoda', 'eiffel tower', 'igloo',
];

export function generate1000Subjects() {
  const subjects = new Set();
  for (const n of NOUNS) {
    if (subjects.size >= 1000) break;
    subjects.add(n);
  }
  for (const c of COLORS) {
    for (const n of NOUNS) {
      if (subjects.size >= 1000) break;
      subjects.add(`${c} ${n}`);
    }
    if (subjects.size >= 1000) break;
  }
  return Array.from(subjects).slice(0, 1000);
}

export async function enqueue1000Jobs() {
  console.log('[Batch] Enqueuing 1,000 diverse catalog subjects into RabbitMQ...');
  const subjects = generate1000Subjects();
  await initRabbitMQ();

  let enqueued = 0;
  const startTime = Date.now();

  for (const subject of subjects) {
    const { prompt, negativePrompt } = enrichPrompt(subject);
    const jobRes = await query(
      `INSERT INTO jobs (subject, prompt, negative_prompt, priority, status)
       VALUES ($1, $2, $3, 1, 'QUEUED') RETURNING id`,
      [subject, prompt, negativePrompt]
    );

    await publishTask({
      schema_version: 1,
      job_id: jobRes.rows[0].id,
      subject,
      prompt,
      negative_prompt: negativePrompt,
      priority: 1,
      size: 256,
      attempt: 1,
    });

    enqueued++;
    if (enqueued % 100 === 0 || enqueued === subjects.length) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[Batch] ${enqueued}/${subjects.length} jobs queued (${elapsed}s)`);
    }
  }
  console.log('[Batch] All 1,000 background generation jobs queued successfully.');
}

if (process.argv[1]?.endsWith('enqueue_1000.js')) {
  enqueue1000Jobs()
    .then(() => setTimeout(() => process.exit(0), 1000))
    .catch((err) => {
      console.error('[Batch] Failed:', err);
      process.exit(1);
    });
}
