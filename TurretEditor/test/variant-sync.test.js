import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFixture, startApp } from './helpers.js';

const MANNED = 'Turret_57mmDeacon_Base';
const UNMANNED = 'Turret_U57mmDeacon_Base';
const MANNED_FILE = 'Common/Defs/ThingDefs_Buildings/Cannons/57mmDeacon.xml';
const UNMANNED_FILE = 'Common/Defs/ThingDefs_Buildings/Unmanned/U57mmDeacon.xml';

test('Manned <-> Unmanned variant mismatch analyzer and directional sync', async (t) => {
  const fixture = makeFixture();
  const app = await startApp();
  t.after(async () => { await app.close(); fixture.cleanup(); });

  const pristineManned = fixture.read(MANNED_FILE);
  const pristineUnmanned = fixture.read(UNMANNED_FILE);

  await app.post('/api/extract');

  await t.test('GET /api/variant-sync lists all Manned <-> Unmanned pairs with mismatch counts', async () => {
    const { status, body } = await app.get('/api/variant-sync');
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.ok(body.count >= 8, `expected at least 8 pairs (6 direct + 2 indirect), got ${body.count}`);

    const deacon = body.pairs.find((p) => p.mannedDefName === MANNED);
    assert.ok(deacon, 'Deacon pair present');
    assert.equal(deacon.unmannedDefName, UNMANNED);
    assert.ok(deacon.sharedMismatchCount > 0, 'Deacon has shared mismatches');

    const mark16 = body.pairs.find((p) => p.mannedDefName === 'Turret_127mmMark16_Base');
    assert.ok(mark16, 'Mark 16 direct pair present');
    assert.equal(mark16.directPairDef, 'Turret_127mmMark16_Base');
    assert.equal(mark16.indirectPairDef, 'Turret_127mmMark16_indirect_Base');
  });

  await t.test('GET /api/variant-sync/:defName resolves from either Manned or Unmanned defName and 404s when unpaired', async () => {
    const { status: s1, body: fromManned } = await app.get(`/api/variant-sync/${MANNED}`);
    assert.equal(s1, 200);
    assert.equal(fromManned.manned.defName, MANNED);
    assert.equal(fromManned.unmanned.defName, UNMANNED);

    const { status: s2, body: fromUnmanned } = await app.get(`/api/variant-sync/${UNMANNED}`);
    assert.equal(s2, 200);
    assert.equal(fromUnmanned.manned.defName, MANNED);
    assert.equal(fromUnmanned.unmanned.defName, UNMANNED);
    assert.equal(fromUnmanned.summary.sharedMismatchCount, fromManned.summary.sharedMismatchCount);

    // Key shared mismatches detected, identity/crew/balance fields excluded by default
    const keys = new Set(fromManned.items.map((i) => i.key));
    assert.ok(keys.has('barrel.firing.projectileSpawnOffset'), 'detects missing projectileSpawnOffset');
    assert.ok(keys.has('gun.parentName'), 'detects BaseTurretGun vs BaseWeaponTurret');
    assert.ok(keys.has('ballistics.canTargetLocations'), 'detects canTargetLocations mismatch');
    assert.ok(keys.has('clamping.enabled'), 'detects missing TurretClampingExtension');
    assert.ok(keys.has('clamping.maxVerticalDeviation'), 'surfaces active child value of enabled clamping ext');

    assert.ok(!keys.has('label'), 'identity label excluded');
    assert.ok(!keys.has('textures.building'), 'variant sprite path excluded');
    assert.ok(!keys.has('comps.isManned'), 'manned comp excluded');
    assert.ok(!keys.has('comps.hasFcs'), 'FCS comp excluded');
    assert.ok(!keys.has('stats.maxHitPoints'), 'balance HP hidden unless includeBalance=true');
    assert.ok(!keys.has('costs'), 'balance costs hidden unless includeBalance=true');

    // Enabling includeBalance surfaces balance differences
    const { body: withBalance } = await app.get(`/api/variant-sync/${MANNED}?includeBalance=true`);
    const balKeys = new Set(withBalance.items.map((i) => i.key));
    assert.ok(balKeys.has('stats.maxHitPoints'));
    assert.ok(balKeys.has('costs'));

    // Unpaired turret returns 404
    const { status: s404 } = await app.get('/api/variant-sync/Turret_100mmBS3_Base');
    assert.equal(s404, 404);
  });

  await t.test('POST /api/variant-sync/apply honors the exact A/B checkbox truth table and injects cleanly', async () => {
    const { body: before } = await app.get(`/api/variant-sync/${MANNED}`);
    const flashItem = before.items.find((i) => i.key === 'barrel.firing.flashOffset');
    const durItem = before.items.find((i) => i.key === 'barrel.firing.durationTicks');
    assert.ok(flashItem && !flashItem.same);
    assert.ok(durItem && !durItem.same);

    const { status, body } = await app.post('/api/variant-sync/apply', {
      defName: MANNED,
      selections: [
        // A checked, B unchecked -> copy Manned (A) value to Unmanned (B)
        { key: 'barrel.firing.projectileSpawnOffset', checkA: true, checkB: false },
        { key: 'gun.parentName', checkA: true, checkB: false },
        { key: 'ballistics.canTargetLocations', checkA: true, checkB: false },
        { key: 'clamping.maxVerticalDeviation', checkA: true, checkB: false }, // also auto-opens clamping.enabled on B
        { key: 'clamping.maxRotationDeviation', checkA: true, checkB: false },

        // B checked, A unchecked -> copy Unmanned (B) value to Manned (A)
        { key: 'barrel.recoil.maxDistance', checkA: false, checkB: true },

        // BOTH checked -> neither A nor B changed
        { key: 'barrel.firing.flashOffset', checkA: true, checkB: true },

        // NEITHER checked -> neither A nor B changed
        { key: 'barrel.firing.durationTicks', checkA: false, checkB: false },
      ],
    });

    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.appliedToB.length, 5);
    assert.equal(body.appliedToA.length, 1);
    assert.equal(body.unchangedCount, 2);

    // Verify B received A's values
    assert.equal(body.unmanned.barrel.firing.projectileSpawnOffset, 3.1);
    assert.equal(body.unmanned.gun.parentName, 'BaseTurretGun');
    assert.equal(body.unmanned.ballistics.canTargetLocations, true);
    assert.equal(body.unmanned.clamping.enabled, true);
    assert.equal(body.unmanned.clamping.maxVerticalDeviation, 2);
    assert.equal(body.unmanned.clamping.maxRotationDeviation, 2);

    // Verify A received B's value
    assert.equal(body.manned.barrel.recoil.maxDistance, 0.5);

    // Verify both-checked and neither-checked items kept their original distinct values on both sides
    assert.equal(body.manned.barrel.firing.flashOffset, flashItem.valueA);
    assert.equal(body.unmanned.barrel.firing.flashOffset, flashItem.valueB);
    assert.equal(body.manned.barrel.firing.durationTicks, durItem.valueA);
    assert.equal(body.unmanned.barrel.firing.durationTicks, durItem.valueB);

    // Inject to XML on disk and verify zero skipped edits
    const { status: injStatus, body: inj } = await app.post('/api/inject');
    assert.equal(injStatus, 200);
    assert.equal(inj.skippedCount, 0, JSON.stringify(inj.skipped));
    assert.equal(inj.filesWritten, 2);

    const afterMannedXml = fixture.read(MANNED_FILE);
    const afterUnmannedXml = fixture.read(UNMANNED_FILE);

    assert.ok(afterUnmannedXml.includes('<projectileSpawnOffset>3.1</projectileSpawnOffset>'));
    assert.ok(afterUnmannedXml.includes('<ThingDef ParentName="BaseTurretGun">'));
    assert.ok(afterUnmannedXml.includes('<canTargetLocations>true</canTargetLocations>'));
    assert.ok(afterUnmannedXml.includes('AbsolutelyMoreCannons.TurretClampingExtension'));
    assert.ok(afterUnmannedXml.includes('<maxVerticalDeviation>2</maxVerticalDeviation>'));
    assert.ok(afterMannedXml.includes('<maxDistance>0.5</maxDistance>'));

    // Rollback restores both files byte-for-byte
    const { body: rb } = await app.post('/api/rollback');
    assert.equal(rb.restoredCount, 2);
    assert.equal(fixture.read(MANNED_FILE), pristineManned);
    assert.equal(fixture.read(UNMANNED_FILE), pristineUnmanned);
  });

  await t.test('copying an unset (null) value from B to A removes the tag cleanly instead of leaving an empty tag', async () => {
    const { status, body } = await app.post('/api/variant-sync/apply', {
      defName: UNMANNED,
      selections: [
        // B has projectileSpawnOffset = null, A has 3.1 -> checking B only removes <projectileSpawnOffset> on A
        { key: 'barrel.firing.projectileSpawnOffset', checkA: false, checkB: true },
      ],
    });
    assert.equal(status, 200);
    assert.equal(body.manned.barrel.firing.projectileSpawnOffset, null);

    const { body: inj } = await app.post('/api/inject');
    assert.equal(inj.skippedCount, 0, JSON.stringify(inj.skipped));
    const afterMannedXml = fixture.read(MANNED_FILE);
    assert.ok(!afterMannedXml.includes('<projectileSpawnOffset>'), 'empty tag removed cleanly');

    await app.post('/api/rollback');
    assert.equal(fixture.read(MANNED_FILE), pristineManned);
  });
});
