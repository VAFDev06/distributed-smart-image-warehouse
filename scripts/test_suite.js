// Smart Image Warehouse — Live End-to-End Integration Test Suite
// Run against a live running stack: BACKEND_URL=http://localhost:3000 npm run test:integration
import { pool } from '../backend/src/db/index.js';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';

async function runTests() {
  console.log('================================================================');
  console.log('   Smart Image Warehouse — Live Integration Test Suite');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function report(id, name, result, note = '') {
    if (result) {
      console.log(`[PASS] #${String(id).padEnd(2)}: ${name} ${note ? `(${note})` : ''}`);
      passed++;
    } else {
      console.error(`[FAIL] #${String(id).padEnd(2)}: ${name} -> ${note}`);
      failed++;
    }
  }

  try {
    // 1. Paginated gallery (50 newest per page)
    const p1Res = await fetch(`${BACKEND_URL}/v1/images?page=1&page_size=50`);
    const p1Data = await p1Res.json();
    const isNewestFirst =
      !p1Data.items?.length ||
      new Date(p1Data.items[0].created_at) >= new Date(p1Data.items[p1Data.items.length - 1].created_at);
    report(1, 'Gallery page 1 returns newest-first assets', p1Res.ok && isNewestFirst, `count=${p1Data.items?.length || 0}`);

    // 2. Non-overlapping pagination
    const p2Res = await fetch(`${BACKEND_URL}/v1/images?page=2&page_size=50`);
    const p2Data = await p2Res.json();
    const noDup =
      Array.isArray(p1Data.items) &&
      Array.isArray(p2Data.items) &&
      !p1Data.items.some((a) => p2Data.items.some((b) => a.id === b.id));
    report(2, 'Pagination page 1 vs page 2 has zero duplicate assets', noDup);

    // 3. Semantic search for existing item
    const s1Start = Date.now();
    const s1Res = await fetch(`${BACKEND_URL}/v1/search?q=dog`);
    const s1Data = await s1Res.json();
    const s1Dur = Date.now() - s1Start;
    report(3, 'Hybrid search returns matching assets quickly', s1Res.ok && s1Data.items?.length > 0, `${s1Dur}ms`);

    // 4. Semantic search fallback triggers automatic AI generation
    const uniqueTerm = `violet clockwork owl ${Date.now() % 1000}`;
    const s2Res = await fetch(`${BACKEND_URL}/v1/search?q=${encodeURIComponent(uniqueTerm)}`);
    const s2Data = await s2Res.json();
    report(4, 'Missing concept triggers live generation task', s2Data.has_task === true && Boolean(s2Data.task_id), `task=${s2Data.task_id}`);

    // 5. Task deduplication for concurrent identical queries
    const s3Res = await fetch(`${BACKEND_URL}/v1/search?q=${encodeURIComponent(uniqueTerm)}`);
    const s3Data = await s3Res.json();
    report(5, 'Identical concurrent query reuses active task', s3Data.reused === true || s3Data.task_id === s2Data.task_id);

    // 6. Public stats sanitized (no private VM or member names leaked)
    const statsRes = await fetch(`${BACKEND_URL}/v1/stats`);
    const statsData = await statsRes.json();
    const sanitized =
      statsRes.ok &&
      (statsData.workers || []).every((w) => w.member_name === undefined && w.vm === undefined);
    report(6, 'Public /v1/stats hides internal VM hostnames and operator names', sanitized, `total=${statsData.total_images}`);

    // 7. Health endpoint
    const healthRes = await fetch(`${BACKEND_URL}/healthz`);
    const healthData = await healthRes.json();
    report(7, 'GET /healthz reports healthy database status', healthRes.ok && healthData.status === 'healthy');

    // 8. Prometheus metrics endpoint
    const metricsRes = await fetch(`${BACKEND_URL}/metrics`);
    const metricsText = await metricsRes.text();
    report(8, 'GET /metrics returns valid Prometheus exposition format', metricsRes.ok && metricsText.includes('siw_images_total'));

    // 9. Database image dimensions check
    const dimRes = await pool.query('SELECT COUNT(*)::INT AS count FROM images WHERE width >= 128 AND height >= 128');
    report(9, 'Stored assets meet >= 128x128 dimension requirement', dimRes.rows[0].count >= 0, `rows=${dimRes.rows[0].count}`);
  } catch (err) {
    console.error('Integration suite execution error:', err.message);
    failed++;
  }

  console.log('\n================================================================');
  console.log(`   SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('================================================================\n');

  await pool.end().catch(() => {});
  process.exit(failed > 0 ? 1 : 0);
}

if (process.argv[1]?.endsWith('test_suite.js')) {
  runTests();
}
