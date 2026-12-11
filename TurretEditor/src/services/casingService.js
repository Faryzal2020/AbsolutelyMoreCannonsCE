import { DefIndex } from '../xml/defIndex.js';
import { DEFS_DIR, STANDALONE_DEFS_DIR } from '../paths.js';
import { listTurrets, getTurret } from './turretService.js';
import { listAmmo } from './ammoService.js';

/**
 * Spent-casing view of a turret, for the Texture Inspector: which ammo of its AmmoSet drops casings, the fleck each
 * one throws, and where the gun ejects them (the weapon's GunDrawExtension).
 *
 * It is derived on every request and never stored. The turret-side values the editor can change (AmmoSet, casing
 * offset and angle, recoil) and an ammo's dropsCasings come from the live records, so a pending edit shows at once;
 * everything else is read fresh from the XML. A turret (a direct and an indirect def are two turrets) is linked to
 * its ammo the way the game links it: weapon CompProperties_AmmoUser.ammoSet -> AmmoSetDef.ammoTypes
 * (ammo def -> projectile def) -> projectile.dropsCasings / casingMoteDefname -> FleckDef.graphicData.texPath.
 */

/** Every node at the end of a tag path, in document order (a merged def holds its parents' nodes first). */
function findAll(node, tags) {
  if (!node) return [];
  if (tags.length === 0) return [node];
  const [tag, ...rest] = tags;
  const out = [];
  for (const c of node.children) {
    if (c.tag === tag) out.push(...findAll(c, rest));
  }
  return out;
}

/** Text of the last match, which is the value the game uses: a child def overrides its parent. */
function lastText(node, ...tags) {
  const all = findAll(node, tags);
  return all.length ? String(all[all.length - 1].text ?? '').trim() : '';
}

const isTrue = (raw) => String(raw).trim().toLowerCase() === 'true';

function num(raw, fallback = 0) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/** "x,y", "(x, y)" or a single number (both axes) -> [x, y]. */
function vec2(raw, fallback) {
  const parts = String(raw ?? '').replace(/[()]/g, '').split(',').map((p) => parseFloat(p.trim()));
  if (parts.length === 1 && Number.isFinite(parts[0])) return [parts[0], parts[0]];
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) return [parts[0], parts[1]];
  return fallback;
}

/** A FloatRange: "min~max" or a single number -> [min, max]. */
function floatRange(raw, fallback) {
  const parts = String(raw ?? '').split('~').map((p) => parseFloat(p.trim()));
  if (parts.length === 1 && Number.isFinite(parts[0])) return [parts[0], parts[0]];
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) return [parts[0], parts[1]];
  return fallback;
}

/**
 * Every def the casing lookup can need. Common/Defs is read last so it wins over a stand-in of the same name;
 * Standalone/Defs holds the stand-ins for Combat Extended's own AmmoSets and casing flecks.
 */
export function casingDefIndex() {
  return new DefIndex().scan(STANDALONE_DEFS_DIR).scan(DEFS_DIR);
}

/** What the inspector needs of a casing FleckDef. The defaults are the game's FleckDef and GraphicData defaults. */
function fleckInfo(index, defName) {
  const entry = index.byDefName.get(defName);
  const found = Boolean(entry && entry.tree.tag === 'FleckDef');
  const merged = found ? index.merged(entry.tree) : null;
  return {
    texPath: lastText(merged, 'graphicData', 'texPath'),
    fleck: {
      found,
      drawSize: vec2(lastText(merged, 'graphicData', 'drawSize'), [1, 1]),
      fadeInTime: num(lastText(merged, 'fadeInTime'), 0),
      solidTime: num(lastText(merged, 'solidTime'), 1),
      fadeOutTime: num(lastText(merged, 'fadeOutTime'), 0),
      rotateTowardsMove: isTrue(lastText(merged, 'rotateTowardsMoveDirection')),
      rotateExtraAngle: num(lastText(merged, 'rotateTowardsMoveDirectionExtraAngle'), 0),
    },
  };
}

/** The ammo of one AmmoSet that drops casings, and how many ammo types the set has in all. */
function casingAmmo(index, ammoSetName, liveAmmo) {
  const setEntry = ammoSetName ? index.byDefName.get(ammoSetName) : null;
  if (!setEntry || !setEntry.tree.tag.includes('AmmoSetDef')) return { ammoCount: 0, ammo: [] };

  const types = findAll(index.merged(setEntry.tree), ['ammoTypes']).flatMap((n) => n.children);
  const ammo = [];
  for (const type of types) {
    const ammoDef = type.tag;
    const projectile = String(type.text ?? '').trim();
    const projEntry = index.byDefName.get(projectile);
    const projMerged = projEntry ? index.merged(projEntry.tree) : null;

    // An ammo record carries dropsCasings of its direct projectile only, so it speaks for that projectile alone.
    const live = liveAmmo.get(ammoDef);
    const drops = live && live.directBulletDef === projectile
      ? Boolean(live.direct?.dropsCasings)
      : isTrue(lastText(projMerged, 'projectile', 'dropsCasings'));
    const moteDef = lastText(projMerged, 'projectile', 'casingMoteDefname');
    // The mod throws nothing for a projectile without a casing fleck name.
    if (!drops || !moteDef) continue;

    const ammoEntry = index.byDefName.get(ammoDef);
    ammo.push({
      defName: ammoDef,
      label: live?.label || lastText(ammoEntry ? index.merged(ammoEntry.tree) : null, 'label') || ammoDef,
      projectile,
      moteDef,
      ...fleckInfo(index, moteDef),
    });
  }
  return { ammoCount: types.length, ammo };
}

/** The casing fields of the weapon's GunDrawExtension. The defaults are those of the class. */
function gunDraw(index, turret) {
  const out = {
    hasGunDraw: Boolean(turret.gunDraw?.enabled),
    offset: [0, 0],
    angleOffset: 0,
    offsetRandomRange: [0, 0],
    rotationRandomRange: 0,
    advanced: false,
    angleOffsetRange: [0, 0],
    lifeTimeOverrideRange: [-1, 1],
    speedOverrideRange: [-1, 1],
  };
  if (!out.hasGunDraw) return out;

  // The two fields the editor can change come from the record; the rest only exist in the XML.
  out.offset = vec2(turret.gunDraw.casingOffset, [0, 0]);
  out.angleOffset = num(turret.gunDraw.casingAngleOffset, 0);

  const weapon = turret.weaponDefName ? index.byDefName.get(turret.weaponDefName) : null;
  const exts = findAll(weapon ? index.merged(weapon.tree) : null, ['modExtensions', 'li'])
    .filter((li) => (li.attrs?.Class || '').includes('GunDrawExtension'));
  const ext = exts.length ? exts[exts.length - 1] : null;
  if (!ext) return out;

  out.offsetRandomRange = vec2(lastText(ext, 'CasingOffsetRandomRange'), out.offsetRandomRange);
  out.rotationRandomRange = num(lastText(ext, 'CasingRotationRandomRange'), 0);
  out.advanced = isTrue(lastText(ext, 'AdvancedCasingVariables'));
  out.angleOffsetRange = floatRange(lastText(ext, 'CasingAngleOffsetRange'), out.angleOffsetRange);
  out.lifeTimeOverrideRange = floatRange(lastText(ext, 'CasingLifeTimeOverrideRange'), out.lifeTimeOverrideRange);
  out.speedOverrideRange = floatRange(lastText(ext, 'CasingSpeedOverrideRange'), out.speedOverrideRange);
  return out;
}

/** The casing view of one live turret record. `liveAmmo` maps ammo defName -> live ammo record. */
export function turretCasing(turret, liveAmmo, index) {
  const ammoSet = turret.ammo?.ammoSet || '';
  const { ammoCount, ammo } = casingAmmo(index, ammoSet, liveAmmo);
  return {
    drops: ammo.length > 0,
    ammoSet,
    ammoCount,
    ammo,
    ...gunDraw(index, turret),
    // recoilAmount of the shoot verb; the mod counts 0 or less as 1 when it throws the casing.
    recoil: num(turret.ballistics?.recoilAmount, 0),
  };
}

const liveAmmoMap = (db) => new Map(listAmmo(db).map((a) => [a.defName, a]));

/** Casing view of every turret, keyed by turret defName. */
export function listCasings(db) {
  const index = casingDefIndex();
  const liveAmmo = liveAmmoMap(db);
  const out = {};
  for (const t of listTurrets(db)) out[t.defName] = turretCasing(t, liveAmmo, index);
  return out;
}

/** Casing view of one turret, or null when the def is unknown. */
export function getCasing(db, defName) {
  const turret = getTurret(db, defName);
  return turret ? turretCasing(turret, liveAmmoMap(db), casingDefIndex()) : null;
}
