/**
 * Safe Local Sandbox Attack Simulator
 * Demonstrates ransomware-like behavioral patterns strictly inside ./sandbox
 * NEVER touches user files. NEVER uses real cryptography.
 * 
 * Run with: npm run simulate:sandbox
 */

const fs = require('fs');
const path = require('path');

const SANDBOX_DIR = path.resolve(process.cwd(), './sandbox');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runSafeSimulation() {
  console.log(`
=============================================================
 ⚡ HARMLESS RANSOMWARE-LIKE BEHAVIOR SIMULATOR (VIVA LAB) ⚡
=============================================================
 Target Directory: ${SANDBOX_DIR}
 Safety Protocol:  Non-destructive dummy file operations ONLY.
=============================================================
`);

  if (!fs.existsSync(SANDBOX_DIR)) {
    fs.mkdirSync(SANDBOX_DIR, { recursive: true });
  }

  // 1. Prepare Base Dummy Files
  console.log('[+] Step 1: Provisioning fresh dummy files in ./sandbox...');
  const baseFiles = [
    'doc_quarterly_report.docx',
    'payroll_ledger_2026.xlsx',
    'medical_records_db.sql',
    'contract_agreement.pdf',
    'customer_pii_export.csv',
    'shadow_volume_1.bak',
    'shadow_volume_2.bak',
    'shadow_volume_3.bak',
    'shadow_volume_4.bak',
    'shadow_volume_5.bak'
  ];

  baseFiles.forEach(f => {
    const p = path.join(SANDBOX_DIR, f);
    fs.writeFileSync(p, `HARMLESS DUMMY DATA FOR TELEMETRY TEST - ${Date.now()}`, 'utf8');
  });

  await sleep(1000);

  // 2. Simulate Attack Signal 1: Rapid Modification Burst (> 8 files in 1 second)
  console.log('[+] Step 2: Simulating Rapid Modification Burst (Writing to 6 files rapidly)...');
  for (let i = 0; i < 6; i++) {
    const targetFile = path.join(SANDBOX_DIR, baseFiles[i]);
    if (fs.existsSync(targetFile)) {
      fs.appendFileSync(targetFile, `\n[SIMULATED ENCRYPTION BURST HEADER ${Date.now()}]`);
      console.log(`    -> Modified: ${baseFiles[i]}`);
    }
    await sleep(60); // Rapid write interval
  }

  await sleep(800);

  // 3. Simulate Attack Signal 2: Mass Extension Anomaly (Renaming to .locked / .crypto)
  console.log('[+] Step 3: Simulating Mass Extension Anomaly (Renaming to .locked & .crypto)...');
  const filesToRename = [
    'doc_quarterly_report.docx',
    'payroll_ledger_2026.xlsx',
    'medical_records_db.sql',
    'contract_agreement.pdf'
  ];

  for (const f of filesToRename) {
    const oldPath = path.join(SANDBOX_DIR, f);
    const newExt = Math.random() > 0.5 ? '.locked' : '.crypto';
    const newPath = path.join(SANDBOX_DIR, `${f}${newExt}`);

    if (fs.existsSync(oldPath)) {
      fs.renameSync(oldPath, newPath);
      console.log(`    -> Renamed: ${f} => ${path.basename(newPath)}`);
    }
    await sleep(80);
  }

  await sleep(800);

  // 4. Simulate Attack Signal 3: Rapid Deletion Spike (Deleting shadow copies)
  console.log('[+] Step 4: Simulating Backup & Shadow Copy Wipe (Deleting 5 .bak files)...');
  const shadowFiles = [
    'shadow_volume_1.bak',
    'shadow_volume_2.bak',
    'shadow_volume_3.bak',
    'shadow_volume_4.bak',
    'shadow_volume_5.bak'
  ];

  for (const f of shadowFiles) {
    const p = path.join(SANDBOX_DIR, f);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
      console.log(`    -> Deleted: ${f}`);
    }
    await sleep(60);
  }

  console.log(`
=============================================================
 [✓] Safe Simulation Sequence Completed Successfully!
 Check your browser dashboard under "Sandbox Telemetry & Detection"
 to view the real-time event stream and multi-signal alerts.
=============================================================
`);
}

runSafeSimulation().catch(err => {
  console.error('[-] Simulation Error:', err.message);
});
