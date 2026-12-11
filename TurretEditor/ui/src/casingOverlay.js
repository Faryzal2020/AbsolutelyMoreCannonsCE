// Pure helpers for the Texture Inspector's casing ejection overlay and its burst-simulation casings
// (no React, testable in node). Mirrors the mod's Casings.ThrowFleck and the game's FleckThrown:
// compass degrees clockwise (0 = North/+Z, 90 = East/+X); CasingOffset is gun-local (+x to the barrel's
// right, +y forward along the barrel); every position is in tiles from the turret centre.
import { rotateVecXZ } from './openTopOverlay.js';

/** The mod throws every casing within this many degrees either side of its ejection direction. */
export const CASING_SPREAD_DEG = 20;
/** Most casings the simulation keeps alive; the oldest go first. */
export const MAX_CASING_PARTICLES = 300;
/** One game tick: the burst simulation and the game's flecks both step at 60 per second. */
export const TICK_SECONDS = 1 / 60;
/** Timings of AMC's casing fleck stand-ins, for a casing whose fleck def is unknown. */
export const DEFAULT_CASING_FLECK = {
  drawSize: [1, 1], fadeInTime: 0, solidTime: 3, fadeOutTime: 0.2, rotateTowardsMove: false, rotateExtraAngle: 0,
};

const mid = (r) => (r.min + r.max) / 2;

/** Unit vector of a compass bearing, as { x: East, z: North }. */
function bearing(deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), z: Math.cos(rad) };
}

/** The weapon's GunDrawExtension as the mod reads it, or null when the weapon has none. */
function gunDrawOf(casing) {
  if (!casing?.hasGunDraw) return null;
  const pair = (v, fallback) => (Array.isArray(v) && v.length >= 2 ? [Number(v[0]) || 0, Number(v[1]) || 0] : fallback);
  return {
    offset: pair(casing.offset, [0, 0]),
    angleOffset: Number(casing.angleOffset) || 0,
    jitter: pair(casing.offsetRandomRange, [0, 0]),
    rotationRandom: Number(casing.rotationRandomRange) || 0,
    advanced: Boolean(casing.advanced),
    angleRange: pair(casing.angleOffsetRange, [0, 0]),
    lifeRange: pair(casing.lifeTimeOverrideRange, [-1, 1]),
    speedRange: pair(casing.speedOverrideRange, [-1, 1]),
  };
}

/** recoilAmount of the verb; the mod counts 0 or less as 1. */
function recoilOf(casing) {
  const recoil = Number(casing?.recoil) || 0;
  return recoil > 0 ? recoil : 1;
}

/** Spawn jitter only applies to a gun that has a CasingOffset. */
function jitterApplies(ext) {
  return Boolean(ext) && (ext.offset[0] !== 0 || ext.offset[1] !== 0) && (ext.jitter[0] !== 0 || ext.jitter[1] !== 0);
}

/**
 * Speed (tiles/second), air time (seconds) and travel (tiles) of a casing.
 * Returns { recoil, speed: {min, max}, airTime: {min, max}, distance: {min, max}, travel }, where travel is the
 * typical distance flown: mean speed x mean air time (the skid after landing is not counted).
 */
export function casingFlight(casing) {
  const ext = gunDrawOf(casing);
  const recoil = recoilOf(casing);
  const drawn = { min: 1.5 * recoil, max: 2 * recoil };
  const speedOverride = Boolean(ext?.advanced && ext.speedRange[0] > 0);
  const lifeOverride = Boolean(ext?.advanced && ext.lifeRange[0] > 0);
  const speed = speedOverride ? { min: ext.speedRange[0], max: ext.speedRange[1] } : drawn;

  // Air time is 1..1.5 over the speed drawn from the recoil (before any override); above 1.5 s it is drawn
  // again as 1..1.5 s.
  const shortest = 1 / drawn.max;
  const longest = 1.5 / drawn.min;
  const redrawn = longest > 1.5;
  let airTime;
  if (lifeOverride) airTime = { min: ext.lifeRange[0], max: ext.lifeRange[1] };
  else if (redrawn) airTime = { min: Math.min(shortest, 1), max: 1.5 };
  else airTime = { min: shortest, max: longest };

  // With no override and no redraw the speed cancels out: the casing flies the drawn 1..1.5 tiles.
  const plain = !speedOverride && !lifeOverride && !redrawn;
  const distance = plain ? { min: 1, max: 1.5 } : { min: speed.min * airTime.min, max: speed.max * airTime.max };
  const travel = plain ? 1.25 : mid(speed) * mid(airTime);
  return { recoil, speed, airTime, distance, travel };
}

/**
 * Casing ejection overlay for a turret aiming along rotationDeg, or null when none of its ammo drops casings.
 * `casing` is the turret's entry of GET /api/casings.
 * Returns {
 *   spawn: {x, z}, jitter: null | [{x, z} x4] (corners of the random spawn box), noGunDraw,
 *   directionDeg (mean flight bearing), direction: {x, z} (its unit vector), fan: {fromDeg, toDeg},
 *   tip: {x, z} (spawn + direction x travel), recoil, speed, airTime, distance, travel
 * }.
 */
export function casingOverlay(casing, rotationDeg) {
  if (!casing?.drops) return null;
  const ext = gunDrawOf(casing);
  const off = ext ? ext.offset : [0, 0];
  const spawn = rotateVecXZ(off[0], off[1], rotationDeg);
  const jitter = jitterApplies(ext)
    ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => rotateVecXZ(
      off[0] + sx * ext.jitter[0],
      off[1] + sy * ext.jitter[1],
      rotationDeg,
    ))
    : null;

  // Sideways from the barrel: 90 degrees clockwise of the aim, plus CasingAngleOffset, plus the advanced range.
  const centre = rotationDeg + 90 + (ext ? ext.angleOffset : 0);
  const extra = ext?.advanced ? ext.angleRange : [0, 0];
  const directionDeg = centre + (extra[0] + extra[1]) / 2;
  const fan = {
    fromDeg: centre + Math.min(extra[0], extra[1]) - CASING_SPREAD_DEG,
    toDeg: centre + Math.max(extra[0], extra[1]) + CASING_SPREAD_DEG,
  };

  const flight = casingFlight(casing);
  const direction = bearing(directionDeg);
  return {
    spawn,
    jitter,
    noGunDraw: !ext,
    directionDeg,
    direction,
    fan,
    tip: { x: spawn.x + direction.x * flight.travel, z: spawn.z + direction.z * flight.travel },
    ...flight,
  };
}

/**
 * One casing as Casings.ThrowFleck throws it for a shot aimed along headingDeg, with the same random ranges.
 * `rand` returns 0..1 like Math.random. Returns the particle stepCasing advances:
 * { x, z, angle (flight bearing), speed (tiles/s), airTime (s left), rotation, rotationRate (deg/s), scale,
 *   skid (speed multiplier per tick once landed), age (s) }.
 */
export function spawnCasing(casing, headingDeg, rand = Math.random) {
  const ext = gunDrawOf(casing);
  const recoil = recoilOf(casing);
  const range = (min, max) => min + (max - min) * rand();

  let angle = headingDeg + 90 + range(-CASING_SPREAD_DEG, CASING_SPREAD_DEG);
  let rotation = headingDeg + 90 + range(-3, 4);
  let speed = range(1.5, 2) * recoil;
  let airTime = range(1, 1.5) / speed;
  if (airTime > 1.5) airTime = range(1, 1.5);

  let at = { x: 0, z: 0 };
  if (ext) {
    let [ox, oy] = ext.offset;
    if (jitterApplies(ext)) {
      ox += range(-ext.jitter[0], ext.jitter[0]);
      oy += range(-ext.jitter[1], ext.jitter[1]);
    }
    at = rotateVecXZ(ox, oy, headingDeg);
    angle += ext.angleOffset;
    if (ext.advanced) {
      angle += range(ext.angleRange[0], ext.angleRange[1]);
      if (ext.lifeRange[0] > 0) airTime = range(ext.lifeRange[0], ext.lifeRange[1]);
      if (ext.speedRange[0] > 0) speed = range(ext.speedRange[0], ext.speedRange[1]);
    }
    rotation += range(-ext.rotationRandom, ext.rotationRandom);
  }

  return {
    x: at.x,
    z: at.z,
    angle,
    speed,
    airTime,
    rotation,
    scale: range(0.3, 0.5),
    rotationRate: range(-150, 150) / recoil,
    skid: range(0.3, 0.95),
    age: 0,
  };
}

/**
 * Advance a casing by one game tick the way the game's FleckThrown does: constant velocity for its air time,
 * then a short skid (speed x skid every tick) until it lies still. A fleck that rotates towards its move
 * direction points along its flight (plus the def's extra angle); any other spins at its rotation rate.
 * Returns false once the fleck's life (fade in + solid + fade out, counted from the throw) is over.
 * Not modelled: bouncing off a filled cell, and the fleck def's acceleration (zero for casings).
 */
export function stepCasing(p, fleck = DEFAULT_CASING_FLECK) {
  if (p.age >= fleck.fadeInTime + fleck.solidTime + fleck.fadeOutTime) return false;
  p.age += TICK_SECONDS;
  if (!(p.airTime > 0) && !(p.speed > 0.01)) return true;

  if (fleck.rotateTowardsMove && p.speed !== 0) p.rotation = p.angle + fleck.rotateExtraAngle;
  else p.rotation += p.rotationRate * TICK_SECONDS;

  if (p.airTime > 0) p.airTime = Math.max(0, p.airTime - TICK_SECONDS);
  if (!(p.airTime > 0) && p.speed > 0.01) {
    p.speed *= p.skid;
    p.rotationRate *= p.skid;
    if (p.speed < 0.02) p.speed = 0;
  }

  const dir = bearing(p.angle);
  p.x += dir.x * p.speed * TICK_SECONDS;
  p.z += dir.z * p.speed * TICK_SECONDS;
  return true;
}

/** Opacity 0..1 of a casing at its age: the fleck def's fade in, solid time and fade out. */
export function casingAlpha(p, fleck = DEFAULT_CASING_FLECK) {
  const { fadeInTime, solidTime, fadeOutTime } = fleck;
  if (p.age <= fadeInTime) return fadeInTime > 0 ? p.age / fadeInTime : 1;
  if (p.age <= fadeInTime + solidTime) return 1;
  if (fadeOutTime <= 0) return 1;
  return Math.max(0, 1 - (p.age - fadeInTime - solidTime) / fadeOutTime);
}

/** Add a casing to the live list, dropping the oldest beyond `max`. */
export function addCasing(particles, particle, max = MAX_CASING_PARTICLES) {
  particles.push(particle);
  if (particles.length > max) particles.splice(0, particles.length - max);
  return particles;
}
