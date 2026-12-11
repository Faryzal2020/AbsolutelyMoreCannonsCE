import test from 'node:test';
import assert from 'node:assert/strict';
import {
  casingOverlay, casingFlight, spawnCasing, stepCasing, casingAlpha, addCasing,
  CASING_SPREAD_DEG, TICK_SECONDS,
} from '../ui/src/casingOverlay.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const nearXZ = (p, x, z) => near(p.x, x) && near(p.z, z);

/** A turret's entry of GET /api/casings, with the GunDrawExtension class defaults. */
const casing = (over = {}) => ({
  drops: true,
  ammo: [{ defName: 'Ammo_Test', label: 'test', moteDef: 'Fleck_Test', texPath: 'Things/Mote/Test' }],
  hasGunDraw: true,
  offset: [0, 0],
  angleOffset: 0,
  offsetRandomRange: [0, 0],
  rotationRandomRange: 0,
  advanced: false,
  angleOffsetRange: [0, 0],
  lifeTimeOverrideRange: [-1, 1],
  speedOverrideRange: [-1, 1],
  recoil: 1,
  ...over,
});

test('casing ejection overlay for the Texture Inspector', async (t) => {
  await t.test('nothing drops casings, no overlay', () => {
    assert.equal(casingOverlay(casing({ drops: false, ammo: [] }), 0), null);
    assert.equal(casingOverlay(null, 0), null);
    assert.equal(casingOverlay(undefined, 90), null);
  });

  await t.test('without an offset the casing leaves the turret centre, 90 degrees clockwise of the aim', () => {
    // Aiming North: ejected East. Aiming East: South. Aiming South: West.
    for (const [heading, x, z] of [[0, 1, 0], [90, 0, -1], [180, -1, 0]]) {
      const o = casingOverlay(casing(), heading);
      assert.ok(nearXZ(o.spawn, 0, 0), JSON.stringify(o.spawn));
      assert.equal(o.directionDeg, heading + 90);
      assert.ok(nearXZ(o.direction, x, z), `heading ${heading}: ${JSON.stringify(o.direction)}`);
      assert.deepEqual(o.fan, { fromDeg: heading + 90 - CASING_SPREAD_DEG, toDeg: heading + 90 + CASING_SPREAD_DEG });
      assert.equal(o.jitter, null);
      assert.equal(o.noGunDraw, false);
    }
  });

  await t.test('CasingOffset turns with the aim: +x is the right of the gun, +y is forward', () => {
    const c = casing({ offset: [0.5, 1] });
    // North: right is East, forward is North.
    assert.ok(nearXZ(casingOverlay(c, 0).spawn, 0.5, 1));
    // East: right is South, forward is East.
    assert.ok(nearXZ(casingOverlay(c, 90).spawn, 1, -0.5));
    // South: right is West, forward is South.
    assert.ok(nearXZ(casingOverlay(c, 180).spawn, -0.5, -1));
  });

  await t.test('the arrow ends the typical travel away from the spawn point, along the ejection direction', () => {
    const o = casingOverlay(casing({ offset: [0.5, 1] }), 0);
    assert.ok(nearXZ(o.tip, 0.5 + o.travel, 1), JSON.stringify(o.tip));
    assert.ok(o.travel > 0);
  });

  await t.test('CasingAngleOffset turns the ejection direction and its fan', () => {
    // -90 turns the default right-hand ejection into straight ahead.
    const ahead = casingOverlay(casing({ angleOffset: -90 }), 90);
    assert.equal(ahead.directionDeg, 90);
    assert.ok(nearXZ(ahead.direction, 1, 0));
    assert.deepEqual(ahead.fan, { fromDeg: 90 - CASING_SPREAD_DEG, toDeg: 90 + CASING_SPREAD_DEG });

    const back = casingOverlay(casing({ angleOffset: 90 }), 0);
    assert.ok(nearXZ(back.direction, 0, -1), 'aiming North with +90: ejected South, behind the gun');
  });

  await t.test('the advanced angle range widens the fan only when AdvancedCasingVariables is set', () => {
    const c = casing({ angleOffset: -90, angleOffsetRange: [-10, 30] });
    const off = casingOverlay(c, 0);
    assert.deepEqual(off.fan, { fromDeg: -CASING_SPREAD_DEG, toDeg: CASING_SPREAD_DEG });

    const on = casingOverlay({ ...c, advanced: true }, 0);
    assert.deepEqual(on.fan, { fromDeg: -10 - CASING_SPREAD_DEG, toDeg: 30 + CASING_SPREAD_DEG });
    assert.equal(on.directionDeg, 10, 'the mean direction is the middle of the range');
  });

  await t.test('a weapon without a GunDrawExtension ejects from the centre and ignores casing fields', () => {
    const o = casingOverlay(casing({ hasGunDraw: false, offset: [2, 2], angleOffset: 45, advanced: true, angleOffsetRange: [5, 5] }), 0);
    assert.equal(o.noGunDraw, true);
    assert.ok(nearXZ(o.spawn, 0, 0));
    assert.equal(o.directionDeg, 90);
  });

  await t.test('the spawn jitter box needs an offset, as in the mod', () => {
    assert.equal(casingOverlay(casing({ offsetRandomRange: [0.2, 0.1] }), 0).jitter, null);
    const o = casingOverlay(casing({ offset: [1, 0], offsetRandomRange: [0.2, 0.1] }), 0);
    assert.equal(o.jitter.length, 4);
    assert.ok(nearXZ(o.jitter[0], 0.8, -0.1) && nearXZ(o.jitter[2], 1.2, 0.1), JSON.stringify(o.jitter));
  });

  await t.test('speed follows the recoil, and recoil of 0 or less counts as 1', () => {
    const one = casingFlight(casing({ recoil: 1 }));
    assert.deepEqual(casingFlight(casing({ recoil: 0 })), one);
    assert.deepEqual(casingFlight(casing({ recoil: -2 })), one);
    const two = casingFlight(casing({ recoil: 2 }));
    assert.ok(two.speed.min > one.speed.min && two.speed.max > one.speed.max);
    assert.ok(two.airTime.max < one.airTime.max, 'a faster casing is in the air for less time');
    assert.ok(one.speed.min < one.speed.max && one.airTime.min < one.airTime.max);
  });

  await t.test('advanced speed and life-time ranges replace the drawn ones only when their minimum is above 0', () => {
    const base = casingFlight(casing());
    const ignored = casingFlight(casing({ advanced: true }));
    assert.deepEqual(ignored, base, 'the class defaults (-1~1) override nothing');

    const over = casingFlight(casing({ advanced: true, speedOverrideRange: [4, 6], lifeTimeOverrideRange: [0.5, 0.75] }));
    assert.deepEqual(over.speed, { min: 4, max: 6 });
    assert.deepEqual(over.airTime, { min: 0.5, max: 0.75 });
    assert.ok(near(over.travel, 5 * 0.625), 'typical travel is mean speed x mean air time');
  });
});

test('casing particles of the burst simulation', async (t) => {
  await t.test('a thrown casing stays inside the mod\'s random ranges', () => {
    const c = casing({ offset: [0.5, 1], angleOffset: 10, recoil: 2 });
    const o = casingOverlay(c, 90);
    for (let i = 0; i < 200; i++) {
      const p = spawnCasing(c, 90);
      assert.ok(nearXZ(p, o.spawn.x, o.spawn.z), 'no jitter: it starts on the spawn point');
      assert.ok(p.angle >= o.fan.fromDeg && p.angle <= o.fan.toDeg, `angle ${p.angle}`);
      assert.ok(p.speed >= o.speed.min && p.speed <= o.speed.max, `speed ${p.speed}`);
      assert.ok(p.airTime >= o.airTime.min - 1e-9 && p.airTime <= o.airTime.max + 1e-9, `air time ${p.airTime}`);
      assert.ok(p.scale >= 0.3 && p.scale <= 0.5);
      assert.ok(p.rotation >= 90 + 90 - 3 && p.rotation <= 90 + 90 + 4);
      assert.ok(Math.abs(p.rotationRate) <= 150 / 2, 'spin is divided by the recoil');
      assert.ok(p.skid >= 0.3 && p.skid <= 0.95);
      assert.equal(p.age, 0);
    }
  });

  await t.test('the random draws map onto the ranges end to end', () => {
    const low = spawnCasing(casing(), 0, () => 0);
    const high = spawnCasing(casing(), 0, () => 1);
    assert.equal(low.angle, 90 - CASING_SPREAD_DEG);
    assert.equal(high.angle, 90 + CASING_SPREAD_DEG);
    assert.ok(low.speed < high.speed);
    assert.ok(low.scale < high.scale);
  });

  await t.test('a slow casing whose air time would pass 1.5 s gets a new one of at most 1.5 s', () => {
    const c = casing({ recoil: 0.1 });
    for (let i = 0; i < 100; i++) assert.ok(spawnCasing(c, 0).airTime <= 1.5);
    assert.ok(casingFlight(c).airTime.max <= 1.5);
  });

  await t.test('spawn jitter and the advanced ranges are drawn per casing', () => {
    const c = casing({
      offset: [1, 0], offsetRandomRange: [0.2, 0.1], advanced: true,
      angleOffsetRange: [-5, 5], speedOverrideRange: [4, 6], lifeTimeOverrideRange: [0.5, 0.75],
    });
    for (let i = 0; i < 100; i++) {
      const p = spawnCasing(c, 0);
      assert.ok(p.x >= 0.8 - 1e-9 && p.x <= 1.2 + 1e-9 && Math.abs(p.z) <= 0.1 + 1e-9, JSON.stringify(p));
      assert.ok(p.angle >= 90 - 5 - CASING_SPREAD_DEG && p.angle <= 90 + 5 + CASING_SPREAD_DEG);
      assert.ok(p.speed >= 4 && p.speed <= 6);
      assert.ok(p.airTime >= 0.5 && p.airTime <= 0.75);
    }
  });

  await t.test('a casing flies straight for its air time, skids to a stop, then lies still until its life ends', () => {
    const fleck = { drawSize: [1, 1], fadeInTime: 0, solidTime: 3, fadeOutTime: 0.2, rotateTowardsMove: false, rotateExtraAngle: 0 };
    const p = { x: 0, z: 0, angle: 90, speed: 2, airTime: 0.5, rotation: 0, rotationRate: 60, scale: 0.4, skid: 0.5, age: 0 };

    const airTicks = Math.round(0.5 / TICK_SECONDS);
    for (let i = 0; i < airTicks - 1; i++) assert.equal(stepCasing(p, fleck), true);
    assert.ok(near(p.x, 2 * (airTicks - 1) * TICK_SECONDS) && near(p.z, 0), 'constant velocity, due East');
    assert.equal(p.speed, 2);
    assert.ok(p.rotation > 0, 'it spins while it flies');

    for (let i = 0; i < 60; i++) stepCasing(p, fleck);
    assert.equal(p.speed, 0, 'landed and stopped');
    const rest = { x: p.x, z: p.z, rotation: p.rotation };
    assert.ok(rest.x > 2 * 0.5 - 1e-6, 'it travelled at least speed x air time');
    assert.equal(casingAlpha(p, fleck), 1);

    let ticks = 0;
    while (stepCasing(p, fleck)) {
      ticks++;
      assert.ok(ticks < 1000, 'the casing must expire');
    }
    assert.deepEqual({ x: p.x, z: p.z, rotation: p.rotation }, rest, 'a casing at rest does not move or turn');
    assert.ok(p.age >= 3.2 - 1e-9 && p.age < 3.2 + 2 * TICK_SECONDS, `life is fade in + solid + fade out from the throw (${p.age})`);
  });

  await t.test('a fleck that rotates towards its move direction points along the flight', () => {
    const fleck = { drawSize: [1, 1], fadeInTime: 0, solidTime: 3, fadeOutTime: 0.2, rotateTowardsMove: true, rotateExtraAngle: 270 };
    const p = { x: 0, z: 0, angle: 100, speed: 1, airTime: 1, rotation: 5, rotationRate: 600, scale: 0.4, skid: 0.5, age: 0 };
    stepCasing(p, fleck);
    assert.equal(p.rotation, 370);
    for (let i = 0; i < 30; i++) stepCasing(p, fleck);
    assert.equal(p.rotation, 370, 'the spin rate is not used');
  });

  await t.test('a casing fades out over the fleck\'s fade-out time', () => {
    const fleck = { fadeInTime: 0, solidTime: 3, fadeOutTime: 0.2 };
    assert.equal(casingAlpha({ age: 0 }, fleck), 1);
    assert.equal(casingAlpha({ age: 3 }, fleck), 1);
    const mid = casingAlpha({ age: 3.1 }, fleck);
    assert.ok(mid > 0 && mid < 1);
    assert.equal(casingAlpha({ age: 3.5 }, fleck), 0);
  });

  await t.test('live casings are capped, oldest first', () => {
    const list = [];
    for (let i = 0; i < 10; i++) addCasing(list, { id: i }, 4);
    assert.deepEqual(list.map((p) => p.id), [6, 7, 8, 9]);
  });
});
