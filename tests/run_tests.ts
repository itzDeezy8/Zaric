import { RaTestSuiteRunner } from '../server/test_runner.js';

async function main() {
  console.log('========================================================');
  console.log('   RA PERSISTENT AUTONOMOUS AI SYSTEM - TEST SUITE      ');
  console.log('========================================================\n');

  const summary = await RaTestSuiteRunner.runAllTests();

  for (const r of summary.results) {
    const symbol = r.passed ? '✓ PASSED' : '✗ FAILED';
    console.log(`[${symbol}] Test #${r.testNumber}: ${r.name}`);
    console.log(`   Category: ${r.category} | Duration: ${r.durationMs}ms`);
    console.log(`   Details: ${r.assertionDetails}`);
    if (r.error) {
      console.log(`   Error: ${r.error}`);
    }
    console.log('');
  }

  console.log('--------------------------------------------------------');
  console.log(`SUMMARY: ${summary.passedCount} / ${summary.totalTests} tests passed (${summary.failedCount} failed)`);
  console.log(`Timestamp: ${summary.timestamp}`);
  console.log('========================================================\n');

  if (summary.failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Test execution failed with fatal error:', err);
  process.exit(1);
});
