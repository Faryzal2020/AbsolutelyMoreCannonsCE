import os
import re
import json
import copy
import shutil
import subprocess
from datetime import date
import xml.etree.ElementTree as ET

# Base directories relative to script location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
MOD_ROOT = os.path.abspath(os.path.join(SITE_DIR, ".."))

DEFS_DIR = os.path.join(MOD_ROOT, "Common", "Defs")
TEXTURES_DIR = os.path.join(MOD_ROOT, "Common", "Textures")

OUTPUT_JSON_PATH = os.path.join(SITE_DIR, "data", "turrets_data.json")
EXTRACTED_IMG_DIR = os.path.join(SITE_DIR, "images", "extracted")

os.makedirs(os.path.dirname(OUTPUT_JSON_PATH), exist_ok=True)
os.makedirs(EXTRACTED_IMG_DIR, exist_ok=True)

CATEGORY_ORDER = [
    "Autocannons",
    "Cannons",
    "Howitzers",
    "Naval Guns",
    "Rotary Cannons",
    "Unmanned",
]

LIST_CONTAINERS = {
    "comps",
    "modExtensions",
    "verbs",
    "placeWorkers",
    "buildingTags",
    "weaponTags",
    "tradeTags",
    "thingCategories",
    "damageMultipliers",
}

MANNED_PARENTS = {"AMCTurretMannedBase", "AMCArtilleryBase"}
AUTO_PARENTS = {"AMCTurretAutoBase", "AMCArtilleryAutoBase"}

raw_defs_by_name = {}       # defName -> (ET.Element, file_path)
raw_defs_by_abstract = {}   # Name (Abstract) -> (ET.Element, file_path)
ammo_sets_by_name = {}      # defName -> AmmoSet dict
recipes_by_product = {}     # product defName -> Recipe dict


def parse_float(val, default=0.0):
    if val is None:
        return default
    try:
        return float(str(val).strip())
    except (ValueError, TypeError):
        return default


def parse_int(val, default=0):
    if val is None:
        return default
    try:
        return int(float(str(val).strip()))
    except (ValueError, TypeError):
        return default


def parse_bool(val, default=False):
    if val is None:
        return default
    return str(val).strip().lower() == "true"


def parse_vec2(raw, fallback=(1.0, 1.0)):
    if raw is None or str(raw).strip() == "":
        return [float(fallback[0]), float(fallback[1])]
    s = str(raw).replace("(", "").replace(")", "").strip()
    parts = [p.strip() for p in s.split(",") if p.strip()]
    try:
        if len(parts) == 1:
            v = float(parts[0])
            return [v, v]
        if len(parts) >= 2:
            return [float(parts[0]), float(parts[1])]
    except ValueError:
        pass
    return [float(fallback[0]), float(fallback[1])]


def parse_vec3(raw, fallback=(0.0, 0.0, 0.0)):
    if raw is None or str(raw).strip() == "":
        return [float(fallback[0]), float(fallback[1]), float(fallback[2])]
    s = str(raw).replace("(", "").replace(")", "").strip()
    parts = [p.strip() for p in s.split(",") if p.strip()]
    try:
        if len(parts) == 2:
            return [float(parts[0]), 0.0, float(parts[1])]
        if len(parts) >= 3:
            return [float(parts[0]), float(parts[1]), float(parts[2])]
    except ValueError:
        pass
    return [float(fallback[0]), float(fallback[1]), float(fallback[2])]


def parse_xml_files():
    """Traverse Common/Defs and load all XML elements and their file paths into memory."""
    for root_dir, _, files in os.walk(DEFS_DIR):
        for f in sorted(files):
            if f.endswith(".xml") and not f.endswith(".bak"):
                file_path = os.path.join(root_dir, f)
                try:
                    tree = ET.parse(file_path)
                    root = tree.getroot()
                    if root.tag != "Defs":
                        continue
                    for elem in root:
                        if not isinstance(elem.tag, str):
                            continue
                        def_name = elem.findtext("defName")
                        abstract_name = elem.attrib.get("Name")
                        is_abstract = elem.attrib.get("Abstract", "false").lower() == "true"

                        if abstract_name:
                            raw_defs_by_abstract[abstract_name] = (elem, file_path)
                        if def_name and not is_abstract:
                            raw_defs_by_name[def_name] = (elem, file_path)

                        if "AmmoSetDef" in elem.tag:
                            if def_name:
                                ammo_types = {}
                                ammo_types_elem = elem.find("ammoTypes")
                                if ammo_types_elem is not None:
                                    for entry in ammo_types_elem:
                                        ammo_types[entry.tag] = entry.text
                                ammo_sets_by_name[def_name] = {
                                    "defName": def_name,
                                    "label": elem.findtext("label"),
                                    "ammoTypes": ammo_types,
                                }
                        elif elem.tag == "RecipeDef":
                            products_elem = elem.find("products")
                            if products_elem is not None:
                                recipe = parse_recipe(elem)
                                for prod in products_elem:
                                    recipes_by_product[prod.tag] = recipe
                except Exception as e:
                    print(f"Error parsing XML file {file_path}: {e}")


def get_ancestry(elem):
    """Return list of ParentName values from nearest parent to root."""
    chain = []
    seen = set()
    cur = elem
    while cur is not None:
        parent_name = cur.attrib.get("ParentName")
        if not parent_name or parent_name in seen:
            break
        seen.add(parent_name)
        chain.append(parent_name)
        entry = raw_defs_by_abstract.get(parent_name) or raw_defs_by_name.get(parent_name)
        cur = entry[0] if entry else None
    return chain


def merge_xml_elements(parent_elem, child_elem):
    """Recursively merge parent and child XML trees matching RimWorld inheritance."""
    if child_elem.attrib.get("Inherit", "true").lower() == "false":
        return copy.deepcopy(child_elem)

    merged = ET.Element(child_elem.tag or parent_elem.tag, {**parent_elem.attrib, **child_elem.attrib})

    # List containers (comps, modExtensions, verbs, etc.) accumulate <li> children
    if merged.tag in LIST_CONTAINERS:
        # Preserve parent items first, then child items (child entries override when queried last-wins)
        for p_child in parent_elem:
            merged.append(copy.deepcopy(p_child))
        for c_child in child_elem:
            merged.append(copy.deepcopy(c_child))
        return merged

    # costList and researchPrerequisites are replaced wholesale when child defines them
    if merged.tag in ("costList", "researchPrerequisites", "selectableBurstCounts", "maxRPMs", "chargeSpeeds"):
        return copy.deepcopy(child_elem)

    parent_children_by_tag = {}
    parent_order = []
    for p_child in parent_elem:
        if p_child.tag == "li":
            parent_order.append(("li", p_child))
        else:
            if p_child.tag not in parent_children_by_tag:
                parent_order.append((p_child.tag, None))
            parent_children_by_tag[p_child.tag] = p_child

    child_children_by_tag = {}
    child_li_items = []
    for c_child in child_elem:
        if c_child.tag == "li":
            child_li_items.append(c_child)
        else:
            child_children_by_tag[c_child.tag] = c_child

    # If both have <li> items (generic list), append child <li> items after parent <li> items
    emitted_tags = set()
    for tag, li_elem in parent_order:
        if tag == "li":
            merged.append(copy.deepcopy(li_elem))
        elif tag in child_children_by_tag:
            p_child = parent_children_by_tag[tag]
            c_child = child_children_by_tag[tag]
            if len(c_child) > 0 or len(p_child) > 0:
                merged.append(merge_xml_elements(p_child, c_child))
            else:
                merged.append(copy.deepcopy(c_child))
            emitted_tags.add(tag)
        else:
            merged.append(copy.deepcopy(parent_children_by_tag[tag]))
            emitted_tags.add(tag)

    for c_child in child_elem:
        if c_child.tag == "li":
            merged.append(copy.deepcopy(c_child))
        elif c_child.tag not in emitted_tags:
            merged.append(copy.deepcopy(c_child))
            emitted_tags.add(c_child.tag)

    merged.text = child_elem.text if (child_elem.text and child_elem.text.strip()) else parent_elem.text
    return merged


def get_merged_xml(elem, _seen=None):
    """Recursively merge attributes and tags from ParentName hierarchy."""
    if _seen is None:
        _seen = set()
    parent_name = elem.attrib.get("ParentName")
    if not parent_name or parent_name in _seen:
        return elem

    entry = raw_defs_by_abstract.get(parent_name) or raw_defs_by_name.get(parent_name)
    if not entry:
        return elem

    _seen.add(parent_name)
    merged_parent = get_merged_xml(entry[0], _seen)
    return merge_xml_elements(merged_parent, elem)


def find_all_by_class(container_elem, class_substr):
    """Return all <li> elements inside container whose Class attribute contains class_substr."""
    if container_elem is None:
        return []
    return [li for li in container_elem.findall("li") if class_substr in li.attrib.get("Class", "")]


def find_last_by_class(container_elem, class_substr):
    matches = find_all_by_class(container_elem, class_substr)
    return matches[-1] if matches else None


def resolve_texture_file(tex_path):
    """Resolve a RimWorld texPath to an existing file in Common/Textures (supports Single, Multi _north, Collection dir)."""
    if not tex_path:
        return None
    clean = tex_path.strip().replace("\\", "/")
    base = os.path.join(TEXTURES_DIR, *clean.split("/"))
    for candidate in (base + ".png", base + ".jpg", base + "_north.png", base + "_North.png"):
        if os.path.isfile(candidate):
            return candidate
    if os.path.isdir(base):
        files = sorted(f for f in os.listdir(base) if f.lower().endswith((".png", ".jpg")))
        if files:
            return os.path.join(base, files[0])
    return None


def copy_ammo_image(tex_path, def_name):
    """Copy ammo icon texture to docs/images/extracted."""
    src_file = resolve_texture_file(tex_path)
    if not src_file:
        return None
    dest_filename = f"{def_name}.png"
    dest_file = os.path.join(EXTRACTED_IMG_DIR, dest_filename)
    try:
        shutil.copy2(src_file, dest_file)
        return f"images/extracted/{dest_filename}"
    except Exception as e:
        print(f"Error copying ammo texture {src_file}: {e}")
        return None


def parse_recipe(elem):
    """Extract crafting recipe details."""
    ingredients = []
    ing_elem = elem.find("ingredients")
    if ing_elem is not None:
        for li in ing_elem.findall("li"):
            count = parse_float(li.findtext("count"), 1.0)
            filter_elem = li.find("filter")
            items = []
            if filter_elem is not None:
                thing_defs = filter_elem.find("thingDefs")
                if thing_defs is not None:
                    items = [t.text.strip() for t in thing_defs.findall("li") if t.text]
            if items:
                ingredients.append({"item": items[0], "count": count})

    work_amount = parse_float(elem.findtext("workAmount"), 0.0)
    products = {}
    products_elem = elem.find("products")
    if products_elem is not None:
        for prod in products_elem:
            products[prod.tag] = parse_int(prod.text, 1)

    return {
        "workAmount": work_amount,
        "ingredients": ingredients,
        "products": products,
    }


def extract_layer_spec(building_elem, weapon_elem):
    """Extract AMC Layering geometry & texture paths for one turret mode."""
    size = parse_vec2(building_elem.findtext("size"), (3, 3))
    graphic_elem = building_elem.find("graphicData")
    base_tex = graphic_elem.findtext("texPath").strip() if (graphic_elem is not None and graphic_elem.findtext("texPath")) else ""
    base_draw_size = parse_vec2(
        graphic_elem.findtext("drawSize") if graphic_elem is not None else None,
        size,
    )

    building_sub = building_elem.find("building")
    top_draw_val = parse_float(building_sub.findtext("turretTopDrawSize") if building_sub is not None else None, 0.0)
    top_draw_size = [top_draw_val, top_draw_val] if top_draw_val > 0 else list(base_draw_size)

    top_tex = ""
    if weapon_elem is not None:
        w_graphic = weapon_elem.find("graphicData")
        if w_graphic is not None and w_graphic.findtext("texPath"):
            top_tex = w_graphic.findtext("texPath").strip()

    ext_elem = building_elem.find("modExtensions")
    barrel_ext = find_last_by_class(ext_elem, "TurretBarrelExtension")

    barrel_tex = ""
    under_tex = ""
    barrel_draw_size = list(top_draw_size)
    barrel_offset = [0.0, 0.0, 0.0]
    barrel_amount = 1
    barrel_spacing = 1.0
    draw_on_top = False

    if barrel_ext is not None:
        bg = barrel_ext.find("barrelGraphic")
        if bg is not None and bg.findtext("texPath"):
            barrel_tex = bg.findtext("texPath").strip()
        ug = barrel_ext.find("underBarrelGraphic")
        if ug is not None and ug.findtext("texPath"):
            under_tex = ug.findtext("texPath").strip()
        bds = parse_float(barrel_ext.findtext("barrelDrawSize"), 0.0)
        if bds > 0:
            barrel_draw_size = [bds, bds]
        barrel_offset = parse_vec3(barrel_ext.findtext("barrelOffset"), (0.0, 0.0, 0.0))
        barrel_amount = max(1, parse_int(barrel_ext.findtext("barrelAmount"), 1))
        barrel_spacing = parse_float(barrel_ext.findtext("barrelSpacing"), 1.0)
        draw_on_top = parse_bool(barrel_ext.findtext("drawOnTop"), False)

    return {
        "footprintSize": size,
        "baseTex": base_tex,
        "baseDrawSize": base_draw_size,
        "topTex": top_tex,
        "topDrawSize": top_draw_size,
        "barrelTex": barrel_tex,
        "underBarrelTex": under_tex,
        "barrelDrawSize": barrel_draw_size,
        "barrelOffset": barrel_offset,
        "barrelAmount": barrel_amount,
        "barrelSpacing": barrel_spacing,
        "drawOnTop": draw_on_top,
    }


def extract_comp_info(building_elem, weapon_elem, ancestry):
    """Extract all specialized comps & mod extensions from building and weapon defs."""
    comps_elem = building_elem.find("comps")
    ext_elem = building_elem.find("modExtensions")
    w_comps_elem = weapon_elem.find("comps") if weapon_elem is not None else None
    w_ext_elem = weapon_elem.find("modExtensions") if weapon_elem is not None else None

    is_manned = (find_last_by_class(comps_elem, "CompProperties_Mannable") is not None) or any(
        p in MANNED_PARENTS for p in ancestry
    )
    is_auto = any(p in AUTO_PARENTS for p in ancestry) or not is_manned

    specialized = {
        "operation": {
            "isManned": is_manned,
            "isAuto": is_auto,
            "hasFcs": find_last_by_class(comps_elem, "CompProperties_TurretFCS") is not None,
            "hasModeSwap": find_last_by_class(comps_elem, "CompProperties_TurretModeSwap") is not None,
            "empVulnerable": find_last_by_class(comps_elem, "CompProperties_Stunnable") is not None,
            "breakdownable": find_last_by_class(comps_elem, "CompProperties_Breakdownable") is not None,
        },
        "enclosed": None,
        "suppressionImmunity": False,
        "cookOff": None,
        "accuracyOverride": None,
        "lightPenalty": None,
        "nightVision": None,
        "viewTransfer": None,
        "fireArc": None,
        "clamping": None,
        "nonSnapRotation": None,
        "barrelPhysics": None,
        "recoilPhysics": None,
        "variableRpm": None,
        "multiBarrel": None,
        "ammoPreservation": None,
        "fireModes": None,
        "chargeBoost": None,
        "prioritizeClosest": None,
        "smoker": None,
        "ciws": None,
        "shellingProps": None,
    }

    # --- Enclosed / Open-Top Gun Shield ---
    enc = find_last_by_class(comps_elem, "CompProperties_EnclosedTurret")
    if enc is not None:
        seat_raw = enc.findtext("seatOffset")
        is_open_top = bool(seat_raw and seat_raw.strip())
        specialized["enclosed"] = {
            "isOpenTop": is_open_top,
            "bulletProtection": round(parse_float(enc.findtext("bulletProtection"), 0.0) * 100, 1),
            "explosiveProtection": round(parse_float(enc.findtext("explosiveProtection"), 0.0) * 100, 1),
            "flameProtection": round(parse_float(enc.findtext("flameProtection"), 0.0) * 100, 1),
            "meleeProtection": round(parse_float(enc.findtext("meleeProtection"), 0.0) * 100, 1),
            "temperatureProtection": round(parse_float(enc.findtext("temperatureProtection"), 0.0) * 100, 1),
            "generalProtection": round(parse_float(enc.findtext("generalProtection"), 0.0) * 100, 1),
            "hidePawnGraphics": parse_bool(enc.findtext("hidePawnGraphics"), not is_open_top),
            "shieldArc": parse_float(enc.findtext("shieldArc"), 0.0) if is_open_top else None,
            "shieldHeight": parse_float(enc.findtext("shieldHeight"), 0.0) if is_open_top else None,
            "shieldArmor": parse_float(enc.findtext("shieldArmor"), 0.0) if is_open_top else None,
        }

    # --- Suppression Immunity ---
    supp = find_last_by_class(ext_elem, "TurretSuppressionImmunityExtension")
    if supp is not None:
        specialized["suppressionImmunity"] = parse_bool(supp.findtext("preventOperatorSuppression"), True)

    # --- Ammo Cook-Off ---
    cook = find_last_by_class(comps_elem, "CompProperties_TurretAmmoCookOff")
    if cook is not None:
        specialized["cookOff"] = {
            "maxExplosiveRadius": parse_float(cook.findtext("maxExplosiveRadius"), 6.0),
            "maxDamage": parse_int(cook.findtext("maxDamage"), 150),
            "minPenForCookOff": parse_float(cook.findtext("minPenForCookOff"), 12.0),
            "highPenForCookOff": parse_float(cook.findtext("highPenForCookOff"), 45.0),
            "hitPointsPercentThreshold": round(parse_float(cook.findtext("hitPointsPercentThreshold"), 0.85) * 100, 1),
            "hasBaseAmmoRack": parse_bool(cook.findtext("hasBaseAmmoRack"), False),
            "chanceToStartFire": round(parse_float(cook.findtext("chanceToStartFire"), 0.35) * 100, 1),
            "cookOffChanceMultiplier": parse_float(cook.findtext("cookOffChanceMultiplier"), 1.0),
            "destroyTurretOnCookOff": parse_bool(cook.findtext("destroyTurretOnCookOff"), True),
        }

    # --- Accuracy Override ---
    acc = find_last_by_class(comps_elem, "CompProperties_AccuracyOverride")
    if acc is not None:
        specialized["accuracyOverride"] = {
            "swayReduction": round(parse_float(acc.findtext("swayReduction"), 0.0) * 100, 1),
            "recoilReduction": round(parse_float(acc.findtext("recoilReduction"), 0.0) * 100, 1),
            "spreadReduction": round(parse_float(acc.findtext("spreadReduction"), 0.0) * 100, 1),
        }

    # --- Light Penalty Extension (weapon or building) ---
    lp = find_last_by_class(w_ext_elem, "TurretLightPenaltyExtension")
    if lp is None:
        lp = find_last_by_class(ext_elem, "TurretLightPenaltyExtension")
    if lp is not None:
        specialized["lightPenalty"] = {
            "pitchDarkGlowThreshold": round(parse_float(lp.findtext("pitchDarkGlowThreshold"), 0.15) * 100, 1),
            "litPenaltyMultiplier": parse_float(lp.findtext("litPenaltyMultiplier"), 0.0),
            "darkPenaltyMultiplier": parse_float(lp.findtext("darkPenaltyMultiplier"), 1.0),
        }

    # --- Night Vision Efficiency (weapon statBases) ---
    if weapon_elem is not None:
        wsb = weapon_elem.find("statBases")
        if wsb is not None and wsb.findtext("NightVisionEfficiency_Weapon"):
            nv = parse_float(wsb.findtext("NightVisionEfficiency_Weapon"), 0.0)
            if nv > 0:
                specialized["nightVision"] = round(nv * 100, 1)

    # --- View Transfer ---
    vt = find_last_by_class(comps_elem, "CompProperties_TurretViewTransfer")
    if vt is not None:
        specialized["viewTransfer"] = {
            "transferViewOrigin": parse_bool(vt.findtext("transferViewOrigin"), True),
            "ignoreSelfOcclusion": parse_bool(vt.findtext("ignoreSelfOcclusion"), True),
        }

    # --- Fire Arc ---
    fa = find_last_by_class(comps_elem, "CompProperties_FireArc")
    if fa is not None:
        span_elem = fa.find("spanRange")
        specialized["fireArc"] = {
            "spanMin": parse_int(span_elem.findtext("min") if span_elem is not None else None, 0),
            "spanMax": parse_int(span_elem.findtext("max") if span_elem is not None else None, 180),
            "maxSpanDeviation": parse_float(fa.findtext("maxSpanDeviation"), 0.0),
        }

    # --- Turret Clamping (weapon or building) ---
    cl = find_last_by_class(w_ext_elem, "TurretClampingExtension")
    if cl is None:
        cl = find_last_by_class(ext_elem, "TurretClampingExtension")
    if cl is not None:
        specialized["clamping"] = {
            "minElevationAngle": parse_float(cl.findtext("minElevationAngle"), 0.0),
            "maxVerticalDeviation": parse_float(cl.findtext("maxVerticalDeviation"), 0.0),
            "maxRotationDeviation": parse_float(cl.findtext("maxRotationDeviation"), 0.0),
            "minRotationAngle": parse_float(cl.findtext("minRotationAngle"), 0.0),
            "maxRotationAngle": parse_float(cl.findtext("maxRotationAngle"), 0.0),
        }

    # --- Non-Snap Rotation ---
    ns = find_last_by_class(ext_elem, "NonSnapTurretExtension")
    if ns is not None:
        spd = parse_float(ns.findtext("speed"), 0.0)
        specialized["nonSnapRotation"] = {
            "turnSpeedDegreesPerTick": spd,
            "turnSpeedDegreesPerSec": round(spd * 60.0, 1),
            "preferredAngleRange": parse_float(ns.findtext("preferedAngleRange"), 0.0),
        }

    # --- Turret Barrel Extension (Physics, Multi-barrel, Rotary, Selectable Burst/RPM) ---
    be = find_last_by_class(ext_elem, "TurretBarrelExtension")
    if be is not None:
        rpms_elem = be.find("maxRPMs")
        rpms = [parse_int(r.text) for r in rpms_elem.findall("li") if r.text] if rpms_elem is not None else []
        bursts_elem = be.find("selectableBurstCounts")
        bursts = [parse_int(b.text) for b in bursts_elem.findall("li") if b.text] if bursts_elem is not None else []
        spin_elem = be.find("spinningAnimation")
        spin_enabled = bool(spin_elem is not None and parse_bool(spin_elem.findtext("enabled"), True))
        spin_max_rpm = parse_float(spin_elem.findtext("maxRPM"), 0.0) if spin_enabled else 0.0
        spin_down = parse_float(spin_elem.findtext("spindownTime"), 0.0) if spin_enabled else 0.0
        spin_barrels = parse_int(spin_elem.findtext("barrelCount"), 6) if spin_enabled else 0

        if rpms or bursts or spin_enabled:
            specialized["variableRpm"] = {
                "maxRPMs": rpms,
                "selectableBurstCounts": bursts,
                "spinningEnabled": spin_enabled,
                "spinningMaxRPM": spin_max_rpm,
                "spinDownTime": spin_down,
                "rotaryBarrels": spin_barrels,
            }

        b_amount = parse_int(be.findtext("barrelAmount"), 1)
        b_seq = parse_bool(be.findtext("sequentialFiring"), False)
        if b_amount > 1:
            specialized["multiBarrel"] = {
                "barrelAmount": b_amount,
                "barrelSpacing": parse_float(be.findtext("barrelSpacing"), 1.0),
                "sequentialFiring": b_seq,
            }

        b_height = parse_float(be.findtext("barrelHeight"), -1.0)
        act_str = parse_float(be.findtext("actuatorStrength"), -1.0)
        head_wt = parse_float(be.findtext("turretHeadWeight"), -1.0)
        ctrl_mode = (be.findtext("controlMode") or "").strip()
        if b_height > 0 or act_str > 0 or head_wt > 0 or ctrl_mode:
            specialized["barrelPhysics"] = {
                "barrelHeight": b_height if b_height > 0 else None,
                "actuatorStrength": act_str if act_str > 0 else None,
                "turretHeadWeight": head_wt if head_wt > 0 else None,
                "controlMode": ctrl_mode or "AutoDetect",
            }

    # --- Turret Recoil Extension (weapon or building) ---
    re_ext = find_last_by_class(w_ext_elem, "TurretRecoilExtension")
    if re_ext is None:
        re_ext = find_last_by_class(ext_elem, "TurretRecoilExtension")
    if re_ext is not None:
        specialized["recoilPhysics"] = {
            "controlMode": (re_ext.findtext("controlMode") or "AutoDetect").strip(),
            "actuatorStrength": parse_float(re_ext.findtext("actuatorStrength"), 1.0),
            "initialJoltMultiplier": parse_float(re_ext.findtext("initialJoltMultiplier"), 1.0),
            "baseSettleShots": parse_int(re_ext.findtext("baseSettleShots"), 6),
            "steadyStateVibration": parse_float(re_ext.findtext("steadyStateVibration"), 0.25),
        }

    # --- Ammo Preservation, Spray Discipline, Mid-Burst Tracking ---
    has_preserve = find_last_by_class(comps_elem, "CompProperties_TurretPreserveAmmo") is not None
    has_spray_comp = find_last_by_class(comps_elem, "CompProperties_TurretSprayDiscipline") is not None
    spray_ext = find_last_by_class(ext_elem, "TurretSprayDisciplineExtension")
    track_ext = find_last_by_class(ext_elem, "TurretTrackingExtension")
    mid_burst_tracking = (track_ext is not None) and parse_bool(track_ext.findtext("enableMidBurstTracking"), True)

    if has_preserve or has_spray_comp or spray_ext is not None or mid_burst_tracking:
        ap = {
            "preserveAmmo": has_preserve,
            "sprayDiscipline": bool(has_spray_comp or spray_ext is not None),
            "enableMidBurstTracking": mid_burst_tracking,
        }
        if spray_ext is not None:
            ap["shotsPerTarget"] = parse_int(spray_ext.findtext("shotsPerTarget"), 10)
            ap["cycleConeDegrees"] = parse_float(spray_ext.findtext("cycleConeDegrees"), 10.0)
        specialized["ammoPreservation"] = ap

    # --- Prioritize Closest ---
    pc = find_last_by_class(comps_elem, "CompProperties_TurretPrioritizeClosest")
    if pc is not None:
        specialized["prioritizeClosest"] = {
            "defaultEnabled": parse_bool(pc.findtext("defaultPrioritizeClosest"), True),
            "commitmentSeconds": parse_float(pc.findtext("commitmentSeconds"), 4.0),
            "visionConeDegrees": parse_float(pc.findtext("visionConeDegrees"), 45.0),
        }

    # --- Fire Modes (weapon comp) ---
    fm = find_last_by_class(w_comps_elem, "CompProperties_FireModes")
    if fm is not None:
        specialized["fireModes"] = {
            "aiUseBurstMode": parse_bool(fm.findtext("aiUseBurstMode"), False),
            "aiAimMode": (fm.findtext("aiAimMode") or "").strip(),
            "aimedBurstShotCount": parse_int(fm.findtext("aimedBurstShotCount"), 0) or None,
            "noSingleShot": parse_bool(fm.findtext("noSingleShot"), False),
            "noSnapshot": parse_bool(fm.findtext("noSnapshot"), False),
        }

    # --- Charge Boost (weapon extension) ---
    cb = find_last_by_class(w_ext_elem, "TurretChargeBoostExtension")
    if cb is not None:
        specialized["chargeBoost"] = {
            "chargeOffset": parse_int(cb.findtext("chargeOffset"), 1),
        }

    # --- Smoker ---
    smk = find_last_by_class(comps_elem, "CompProperties_TurretSmoker")
    if smk is not None:
        m_on = parse_bool(smk.findtext("muzzleEnabled"), False)
        h_on = parse_bool(smk.findtext("heatEnabled"), False)
        s_on = parse_bool(smk.findtext("shockwaveEnabled"), False)
        if m_on or h_on or s_on:
            specialized["smoker"] = {
                "muzzle": m_on,
                "heat": h_on,
                "shockwave": s_on,
                "shockwaveRadius": parse_float(smk.findtext("shockwaveRadius"), 0.0) if s_on else 0.0,
            }

    return specialized


def parse_gun_and_ammo(gun_def_name):
    """Extract weapon verbs, charges, magazine, and linked ammunition stats."""
    if gun_def_name not in raw_defs_by_name:
        return None, None, None, []

    raw_gun, _ = raw_defs_by_name[gun_def_name]
    gun_elem = get_merged_xml(raw_gun)

    stat_bases = gun_elem.find("statBases")
    sights = parse_float(stat_bases.findtext("SightsEfficiency") if stat_bases is not None else None, 1.0)
    spread = parse_float(stat_bases.findtext("ShotSpread") if stat_bases is not None else None, 0.0)
    sway = parse_float(stat_bases.findtext("SwayFactor") if stat_bases is not None else None, 0.0)
    cooldown = parse_float(stat_bases.findtext("RangedWeapon_Cooldown") if stat_bases is not None else None, 0.0)

    verbs_elem = gun_elem.find("verbs")
    verb_info = {}
    ciws_info = None

    if verbs_elem is not None:
        for li in verbs_elem.findall("li"):
            cls = li.attrib.get("Class", "")
            if "VerbProperties_CIWS" in cls:
                target_type = "Skyfallers" if "Skyfaller" in cls else "Projectiles"
                if ciws_info is None:
                    ciws_info = {
                        "isCIWS": True,
                        "interceptionRange": parse_float(li.findtext("range"), 0.0),
                        "burstCount": parse_int(li.findtext("burstShotCount"), 0),
                        "ticksBetweenShots": parse_int(li.findtext("ticksBetweenBurstShots"), 1),
                        "targets": [target_type],
                    }
                else:
                    if target_type not in ciws_info["targets"]:
                        ciws_info["targets"].append(target_type)
                    ciws_info["interceptionRange"] = max(ciws_info["interceptionRange"], parse_float(li.findtext("range"), 0.0))
            elif "VerbPropertiesCE" in cls or "VerbProperties" in cls or not cls:
                warmup = parse_float(li.findtext("warmupTime"), 0.0)
                min_range = parse_float(li.findtext("minRange"), 0.0)
                max_range = parse_float(li.findtext("range"), 0.0)
                burst_count = parse_int(li.findtext("burstShotCount"), 1)
                ticks_between = parse_int(li.findtext("ticksBetweenBurstShots"), 0)
                rpm = round(3600.0 / ticks_between, 0) if ticks_between > 0 else 0

                verb_info = {
                    "verbClass": li.findtext("verbClass", ""),
                    "warmupTime": warmup,
                    "minRange": min_range,
                    "range": max_range,
                    "burstShotCount": burst_count,
                    "ticksBetweenBurstShots": ticks_between,
                    "calculatedRPM": rpm,
                    "recoilAmount": parse_float(li.findtext("recoilAmount"), 0.0),
                    "circularError": parse_float(li.findtext("circularError"), 0.0),
                    "indirectFirePenalty": parse_float(li.findtext("indirectFirePenalty"), 0.0),
                    "requireLineOfSight": parse_bool(li.findtext("requireLineOfSight"), True),
                }

    ammo_set_name = None
    mag_size = 0
    reload_time = 0.0
    charge_speeds = []

    comps_elem = gun_elem.find("comps")
    if comps_elem is not None:
        for li in comps_elem.findall("li"):
            cls = li.attrib.get("Class", "")
            if "CompProperties_AmmoUser" in cls:
                mag_size = parse_int(li.findtext("magazineSize"), 0)
                reload_time = parse_float(li.findtext("reloadTime"), 0.0)
                ammo_set_name = li.findtext("ammoSet")
            elif "CompProperties_Charges" in cls:
                speeds_elem = li.find("chargeSpeeds")
                if speeds_elem is not None:
                    charge_speeds = [parse_float(s.text) for s in speeds_elem.findall("li") if s.text]

    ammunitions = []
    if ammo_set_name and ammo_set_name in ammo_sets_by_name:
        ammo_set = ammo_sets_by_name[ammo_set_name]
        for ammo_def_name, proj_def_name in ammo_set["ammoTypes"].items():
            ammo_data = parse_single_ammo(ammo_def_name, proj_def_name)
            if ammo_data:
                ammunitions.append(ammo_data)

    weapon_stats = {
        "gunDefName": gun_def_name,
        "sightsEfficiency": sights,
        "shotSpread": spread,
        "swayFactor": sway,
        "cooldown": cooldown,
        "magazineSize": mag_size,
        "reloadTime": reload_time,
        "chargeSpeeds": charge_speeds,
        "verb": verb_info,
        "ciws": ciws_info,
    }

    return gun_elem, weapon_stats, ciws_info, ammunitions


def parse_single_ammo(ammo_def_name, proj_def_name):
    """Extract individual ammo def, recipe, and projectile stats."""
    if ammo_def_name not in raw_defs_by_name:
        return None

    ammo_elem = get_merged_xml(raw_defs_by_name[ammo_def_name][0])
    label = ammo_elem.findtext("label", ammo_def_name)
    description = ammo_elem.findtext("description", "")
    ammo_class = ammo_elem.findtext("ammoClass", "Standard")

    stat_bases = ammo_elem.find("statBases")
    market_value = parse_float(stat_bases.findtext("MarketValue") if stat_bases is not None else None, 0.0)
    mass = parse_float(stat_bases.findtext("Mass") if stat_bases is not None else None, 0.0)
    bulk = parse_float(stat_bases.findtext("Bulk") if stat_bases is not None else None, 0.0)

    graphic_elem = ammo_elem.find("graphicData")
    tex_path = graphic_elem.findtext("texPath") if graphic_elem is not None else None
    image_url = copy_ammo_image(tex_path, ammo_def_name)

    recipe_info = recipes_by_product.get(ammo_def_name)
    proj_info = parse_projectile(proj_def_name)

    return {
        "defName": ammo_def_name,
        "label": label,
        "description": description,
        "ammoClass": ammo_class,
        "marketValue": market_value,
        "mass": mass,
        "bulk": bulk,
        "imageUrl": image_url,
        "recipe": recipe_info,
        "projectile": proj_info,
    }


def parse_projectile(proj_def_name):
    """Extract projectile speed, damage, AP, fragments, airburst, guided, nuclear, and shelling props."""
    if proj_def_name not in raw_defs_by_name:
        return {"defName": proj_def_name}

    proj_elem = get_merged_xml(raw_defs_by_name[proj_def_name][0])
    thing_class = proj_elem.findtext("thingClass", "")

    speed = 0.0
    damage_def = "Bomb"
    damage_base = 0.0
    ap_sharp = 0.0
    ap_blunt = 0.0
    exp_radius = 0.0
    damage_radius = 0.0
    shake_factor = 0.0
    shelling_props = None
    guided_props = None

    proj_props = proj_elem.find("projectile")
    if proj_props is not None:
        speed = parse_float(proj_props.findtext("speed"), 0.0)
        damage_def = proj_props.findtext("damageDef", "Bomb")
        damage_base = parse_float(proj_props.findtext("damageAmountBase"), 0.0)
        ap_sharp = parse_float(proj_props.findtext("armorPenetrationSharp"), 0.0)
        ap_blunt = parse_float(proj_props.findtext("armorPenetrationBlunt"), 0.0)
        exp_radius = parse_float(proj_props.findtext("explosionRadius"), 0.0)
        damage_radius = parse_float(proj_props.findtext("damageRadius"), 0.0)
        shake_factor = parse_float(proj_props.findtext("screenShakeFactor"), 0.0)

        sp = proj_props.find("shellingProps")
        if sp is not None:
            shelling_props = {
                "range": parse_float(sp.findtext("range"), 0.0),
                "tilesPerTick": parse_float(sp.findtext("tilesPerTick"), 0.0),
                "damage": parse_float(sp.findtext("damage"), 1.0),
            }

        if (
            proj_props.findtext("guidanceOnDescending")
            or proj_props.findtext("homingAcceleration")
            or proj_props.findtext("vlsLaunchAngle")
        ):
            guided_props = {
                "guidanceOnDescending": parse_bool(proj_props.findtext("guidanceOnDescending"), False),
                "homingAcceleration": parse_float(proj_props.findtext("homingAcceleration"), 0.0),
                "retargetRadius": parse_float(proj_props.findtext("retargetRadius"), 0.0),
                "guidanceDelay": parse_float(proj_props.findtext("guidanceDelay"), 0.0),
                "vlsLaunchAngle": parse_float(proj_props.findtext("vlsLaunchAngle"), 0.0),
                "trajectoryWorker": proj_props.findtext("trajectoryWorkerClass") or proj_props.findtext("trajectoryWorker") or "",
            }

    sec_explosive = None
    fragments = None
    airburst = None
    nuclear = None
    charge_boost = None

    comps_elem = proj_elem.find("comps")
    if comps_elem is not None:
        for li in comps_elem.findall("li"):
            cls = li.attrib.get("Class", "")
            if "CompProperties_ExplosiveCE" in cls:
                sec_explosive = {
                    "damage": parse_float(li.findtext("damageAmountBase"), 0.0),
                    "damageDef": li.findtext("explosiveDamageType", "Bomb"),
                    "radius": parse_float(li.findtext("explosiveRadius"), 0.0),
                }
            elif "CompProperties_Fragments" in cls:
                frag_list = []
                frags_elem = li.find("fragments")
                if frags_elem is not None:
                    for item in frags_elem:
                        frag_list.append({"type": item.tag, "count": parse_int(item.text, 1)})
                fragments = {
                    "fragmentList": frag_list,
                    "fragAngleRange": li.findtext("fragAngleRange", ""),
                }
            elif "CompProperties_AirburstFragments" in cls:
                airburst_frags = []
                frags_elem = li.find("fragments")
                if frags_elem is not None:
                    for item in frags_elem.findall("li"):
                        t_def = item.findtext("thingDef")
                        cnt = parse_int(item.findtext("count"), 1)
                        if t_def:
                            airburst_frags.append({"type": t_def, "count": cnt})
                airburst = {
                    "subFragments": airburst_frags,
                    "fragAngleRange": li.findtext("fragAngleRange", ""),
                    "fragXZAngleRange": li.findtext("fragXZAngleRange", ""),
                }

    extensions_elem = proj_elem.find("modExtensions")
    if extensions_elem is not None:
        for li in extensions_elem.findall("li"):
            cls = li.attrib.get("Class", "")
            if "AirburstExtension" in cls:
                if not airburst:
                    airburst = {}
                airburst["type"] = li.findtext("type", "Flak")
                airburst["armingTicks"] = parse_int(li.findtext("armingTicks"), 0)
                airburst["proximityRadius"] = parse_float(li.findtext("proximityRadius"), 0.0)
                airburst["burstAltitude"] = parse_float(li.findtext("burstAltitude"), 0.0)
            elif "NuclearDetonationExtension" in cls:
                nuclear = {
                    "zone1CoreRadius": parse_float(li.findtext("zone1CoreRadius"), 22.0),
                    "zone2OuterRadius": parse_float(li.findtext("zone2OuterRadius"), 75.0),
                    "zone2MaxDamage": parse_float(li.findtext("zone2MaxDamage"), 2200.0),
                    "zone3ThermalRadius": parse_float(li.findtext("zone3ThermalRadius"), 95.0),
                    "zone3EmpRadius": parse_float(li.findtext("zone3EmpRadius"), 105.0),
                    "zone4FalloutRadius": parse_float(li.findtext("zone4FalloutRadius"), 60.0),
                    "zone4DurationHours": round(parse_int(li.findtext("zone4DurationTicks"), 18000) / 2500.0, 1),
                }
            elif "TurretChargeBoostExtension" in cls:
                charge_boost = parse_int(li.findtext("chargeOffset"), 1)

    return {
        "defName": proj_def_name,
        "thingClass": thing_class,
        "speed": speed,
        "damageDef": damage_def,
        "damageAmountBase": damage_base,
        "armorPenetrationSharp": ap_sharp,
        "armorPenetrationBlunt": ap_blunt,
        "explosionRadius": exp_radius,
        "damageRadius": damage_radius,
        "screenShakeFactor": shake_factor,
        "secondaryExplosive": sec_explosive,
        "fragments": fragments,
        "airburst": airburst,
        "guided": guided_props,
        "nuclear": nuclear,
        "chargeBoost": charge_boost,
        "shellingProps": shelling_props,
    }


def determine_category_and_caliber(file_path, def_name, label, desc):
    """Map turret folder and XML details into canonical category, display caliber, and numeric caliberMm."""
    norm_path = file_path.replace("\\", "/")
    cat = "Cannons"
    if "/Autocannons/" in norm_path:
        cat = "Autocannons"
    elif "/Cannons/" in norm_path:
        cat = "Cannons"
    elif "/Howitzers/" in norm_path:
        cat = "Howitzers"
    elif "/Naval Guns/" in norm_path or "/NavalGuns/" in norm_path:
        cat = "Naval Guns"
    elif "/RotaryCannons/" in norm_path or "/Rotary/" in norm_path:
        cat = "Rotary Cannons"
    elif "/Unmanned/" in norm_path:
        cat = "Unmanned"

    # Extract bore diameter in mm with strict priority so cartridge case length (e.g. 25x137mm -> 25mm)
    # never overrides bore diameter, and camelCase defNames (e.g. Turret_76mmOtomelaraC_Base) match cleanly.
    caliber_mm = 0.0

    # 1. Bore x Case pattern in label/desc (e.g. "20x138mm", "40x365mm", "25x137mm")
    m_cart = re.search(r"(\d+(?:\.\d+)?)\s*x\s*\d+(?:\.\d+)?\s*(mm|cm)\b", label + " " + desc, re.IGNORECASE)
    # 2. Explicit caliber in defName (e.g. "Turret_U57mmAECDeacon_Base", "Turret_76mmOtomelaraC_Base")
    m_def = re.search(r"(\d+(?:\.\d+)?)(mm|cm)", def_name, re.IGNORECASE)
    # 3. Explicit caliber in label (e.g. "12.7cm SK C/34", "7.5 cm le.IG 18", "155mm GCT")
    m_lbl = re.search(r"(?<![x×\d])(\d+(?:\.\d+)?)\s*(mm|cm)\b", label, re.IGNORECASE)
    # 4. Fallback in description (avoiding "x137mm" by negative lookbehind on x/×)
    m_desc = re.search(r"(?<![x×\d])(\d+(?:\.\d+)?)\s*(mm|cm)\b", desc, re.IGNORECASE)

    match = m_def or m_cart or m_lbl or m_desc
    if match:
        val = float(match.group(1))
        unit = match.group(2).lower()
        mult = 10.0 if unit == "cm" else 1.0
        caliber_mm = round(val * mult, 1)

    if caliber_mm > 0:
        caliber = f"{int(caliber_mm) if float(caliber_mm).is_integer() else caliber_mm}mm"
    else:
        caliber = "N/A"

    return cat, caliber, caliber_mm


def extract_all_turrets():
    """Main extraction routine for building unified turret objects."""
    parse_xml_files()

    building_defs = []
    for def_name, (elem, file_path) in raw_defs_by_name.items():
        if "ThingDefs_Buildings" not in file_path.replace("\\", "/"):
            continue
        merged_check = get_merged_xml(elem)
        building_elem = merged_check.find("building")
        if building_elem is not None and building_elem.find("turretGunDef") is not None:
            building_defs.append((def_name, elem, file_path))

    turret_groups = {}
    for def_name, elem, file_path in building_defs:
        if def_name.endswith("_indirect_Base"):
            base_id = def_name[: -len("_indirect_Base")]
            turret_groups.setdefault(base_id, {})["indirect"] = (def_name, elem, file_path)
        else:
            base_id = def_name[: -len("_Base")] if def_name.endswith("_Base") else def_name
            turret_groups.setdefault(base_id, {})["direct"] = (def_name, elem, file_path)

    final_turrets_list = []

    for group_id, group in turret_groups.items():
        direct_tuple = group.get("direct")
        indirect_tuple = group.get("indirect")

        primary_def_name, primary_raw, primary_file = direct_tuple if direct_tuple else indirect_tuple
        primary_elem = get_merged_xml(primary_raw)
        primary_ancestry = get_ancestry(primary_raw)

        label = primary_elem.findtext("label", group_id)
        clean_label = re.sub(r"\s*\(indirect\)", "", label, flags=re.IGNORECASE).strip()
        description = (primary_elem.findtext("description") or "").strip()

        category, caliber, caliber_mm = determine_category_and_caliber(
            primary_file, primary_def_name, clean_label, description
        )

        stat_bases = primary_elem.find("statBases")
        hp = parse_float(stat_bases.findtext("MaxHitPoints") if stat_bases is not None else None, 100.0)
        work = parse_float(stat_bases.findtext("WorkToBuild") if stat_bases is not None else None, 10000.0)
        mass = parse_float(stat_bases.findtext("Mass") if stat_bases is not None else None, 1.0)
        bulk = parse_float(stat_bases.findtext("Bulk") if stat_bases is not None else None, 1.0)
        flammability = parse_float(stat_bases.findtext("Flammability") if stat_bases is not None else None, 0.7)
        beauty = parse_float(stat_bases.findtext("Beauty") if stat_bases is not None else None, 0.0)
        shooting_acc = parse_float(stat_bases.findtext("ShootingAccuracyTurret") if stat_bases is not None else None, 0.0)

        size_v = parse_vec2(primary_elem.findtext("size"), (3, 3))
        size = [int(size_v[0]), int(size_v[1])]

        costs = {}
        cost_elem = primary_elem.find("costList")
        if cost_elem is not None:
            for c in cost_elem:
                costs[c.tag] = parse_int(c.text, 1)

        steel_cost = costs.get("Steel", 0)
        skill_req = parse_int(primary_elem.findtext("constructionSkillPrerequisite"), 0)
        terrain = primary_elem.findtext("terrainAffordanceNeeded", "Heavy")

        research_reqs = []
        res_elem = primary_elem.find("researchPrerequisites")
        if res_elem is not None:
            research_reqs = [r.text.strip() for r in res_elem.findall("li") if r.text]

        comps_elem = primary_elem.find("comps")
        power = 0.0
        if comps_elem is not None:
            pwr = find_last_by_class(comps_elem, "CompProperties_Power")
            if pwr is not None:
                power = parse_float(pwr.findtext("basePowerConsumption"), 0.0)

        direct_mode = None
        indirect_mode = None
        direct_gun_elem = None
        indirect_gun_elem = None
        direct_layers = None
        indirect_layers = None
        all_ammo_list = []
        ciws_global = None

        if direct_tuple:
            _, d_raw, _ = direct_tuple
            d_elem = get_merged_xml(d_raw)
            d_bldg = d_elem.find("building")
            d_gun_def = d_bldg.findtext("turretGunDef")
            d_cooldown = parse_float(d_bldg.findtext("turretBurstCooldownTime"), 0.0)

            direct_gun_elem, d_wstats, d_ciws, d_ammo = parse_gun_and_ammo(d_gun_def)
            if d_wstats:
                d_wstats["turretCooldown"] = d_cooldown
                direct_mode = d_wstats
            if d_ciws:
                ciws_global = d_ciws
            all_ammo_list.extend(d_ammo)
            direct_layers = extract_layer_spec(d_elem, direct_gun_elem)

        if indirect_tuple:
            _, i_raw, _ = indirect_tuple
            i_elem = get_merged_xml(i_raw)
            i_bldg = i_elem.find("building")
            i_gun_def = i_bldg.findtext("turretGunDef")
            i_cooldown = parse_float(i_bldg.findtext("turretBurstCooldownTime"), 0.0)

            indirect_gun_elem, i_wstats, i_ciws, i_ammo = parse_gun_and_ammo(i_gun_def)
            if i_wstats:
                i_wstats["turretCooldown"] = i_cooldown
                indirect_mode = i_wstats
            if i_ciws and not ciws_global:
                ciws_global = i_ciws
            all_ammo_list.extend(i_ammo)
            indirect_layers = extract_layer_spec(i_elem, indirect_gun_elem)

        primary_gun_elem = direct_gun_elem if direct_gun_elem is not None else indirect_gun_elem
        specialized = extract_comp_info(primary_elem, primary_gun_elem, primary_ancestry)

        # Check if indirect mode adds clamping/chargeBoost/etc. not present on direct
        if direct_tuple and indirect_tuple and indirect_gun_elem is not None:
            i_elem = get_merged_xml(indirect_tuple[1])
            i_spec = extract_comp_info(i_elem, indirect_gun_elem, get_ancestry(indirect_tuple[1]))
            if not specialized["chargeBoost"] and i_spec["chargeBoost"]:
                specialized["chargeBoost"] = i_spec["chargeBoost"]
            if not specialized["clamping"] and i_spec["clamping"]:
                specialized["clamping"] = i_spec["clamping"]

        # Merge ammo entries across direct and indirect modes
        unique_ammo = {}
        for a in all_ammo_list:
            adn = a["defName"]
            if adn not in unique_ammo:
                unique_ammo[adn] = a
            else:
                existing_p = unique_ammo[adn]["projectile"]
                new_p = a["projectile"]
                for key in ("shellingProps", "guided", "nuclear", "chargeBoost", "secondaryExplosive", "fragments"):
                    if new_p.get(key) and not existing_p.get(key):
                        existing_p[key] = new_p[key]
                if new_p.get("airburst"):
                    if not existing_p.get("airburst"):
                        existing_p["airburst"] = new_p["airburst"]
                    else:
                        existing_p["airburst"].update(new_p["airburst"])
                if new_p.get("damageAmountBase", 0) > existing_p.get("damageAmountBase", 0):
                    existing_p["damageAmountBase"] = new_p["damageAmountBase"]
                    existing_p["damageDef"] = new_p["damageDef"]
                if new_p.get("armorPenetrationSharp", 0) > existing_p.get("armorPenetrationSharp", 0):
                    existing_p["armorPenetrationSharp"] = new_p["armorPenetrationSharp"]

        ammo_final = list(unique_ammo.values())

        if ciws_global:
            specialized["ciws"] = ciws_global

        fire_modes = []
        if direct_mode:
            fire_modes.append("Direct")
        if indirect_mode:
            fire_modes.append("Indirect")

        # Global max shelling range & speed
        max_shelling_range = 0.0
        shelling_tiles_per_tick = 0.0
        for a in ammo_final:
            sp = a.get("projectile", {}).get("shellingProps")
            if sp:
                max_shelling_range = max(max_shelling_range, parse_float(sp.get("range"), 0.0))
                shelling_tiles_per_tick = max(shelling_tiles_per_tick, parse_float(sp.get("tilesPerTick"), 0.0))
        if max_shelling_range > 0 or shelling_tiles_per_tick > 0:
            specialized["shellingProps"] = {
                "range": max_shelling_range,
                "tilesPerTick": shelling_tiles_per_tick,
            }

        has_airburst = any(a.get("projectile", {}).get("airburst") for a in ammo_final)
        has_guided = any(a.get("projectile", {}).get("guided") for a in ammo_final)
        has_nuclear = any(a.get("projectile", {}).get("nuclear") for a in ammo_final)

        badges = []
        if len(fire_modes) > 1:
            badges.append("Dual Mode")
        if specialized["enclosed"]:
            if specialized["enclosed"]["isOpenTop"]:
                badges.append("Open-Top Shield")
            else:
                badges.append("Enclosed")
        if specialized["suppressionImmunity"]:
            badges.append("Suppression Immune")
        if specialized["operation"]["hasFcs"]:
            badges.append("FCS Compatible")
        if specialized["ciws"]:
            badges.append("CIWS")
        if specialized["shellingProps"]:
            badges.append("Cross-Map Shelling")
        if has_airburst:
            badges.append("Airburst / Flak")
        if has_guided:
            badges.append("Guided / VLS")
        if has_nuclear:
            badges.append("Nuclear")
        if specialized["variableRpm"]:
            if specialized["variableRpm"]["maxRPMs"]:
                badges.append("Variable RPM")
            if specialized["variableRpm"]["selectableBurstCounts"]:
                badges.append("Selectable Burst")
        if specialized["multiBarrel"]:
            badges.append("Multi-Barrel")
        if specialized["ammoPreservation"]:
            if specialized["ammoPreservation"].get("preserveAmmo"):
                badges.append("Preserve Ammo")
            if specialized["ammoPreservation"].get("sprayDiscipline"):
                badges.append("Spray Discipline")
            if specialized["ammoPreservation"].get("enableMidBurstTracking"):
                badges.append("Mid-Burst Tracking")
        if specialized["clamping"]:
            badges.append("Turret Clamping")
        if specialized["fireArc"]:
            badges.append("Fire Arc")
        if specialized["accuracyOverride"]:
            badges.append("Stabilized Optics")
        if specialized["nightVision"]:
            badges.append("Night Vision")
        if specialized["lightPenalty"]:
            badges.append("Low-Light Optics")
        if specialized["viewTransfer"]:
            badges.append("Elevated LoS")
        if specialized["cookOff"]:
            badges.append("Ammo Cook-Off")

        primary_layers = direct_layers or indirect_layers
        has_distinct_indirect_layers = bool(
            direct_layers and indirect_layers and direct_layers != indirect_layers
        )

        image_url = f"images/extracted/{group_id}.png"
        indirect_image_url = f"images/extracted/{group_id}_indirect.png" if has_distinct_indirect_layers else image_url

        turret_entry = {
            "id": group_id,
            "defName": primary_def_name,
            "label": clean_label,
            "description": description,
            "category": category,
            "caliber": caliber,
            "caliberMm": caliber_mm,
            "imageUrl": image_url,
            "indirectImageUrl": indirect_image_url,
            "layers": {
                "direct": direct_layers,
                "indirect": indirect_layers if (has_distinct_indirect_layers or direct_layers is None) else None,
            },
            "fireModes": fire_modes,
            "badges": badges,
            "common": {
                "maxHitPoints": hp,
                "workToBuild": work,
                "steelCost": steel_cost,
                "mass": mass,
                "bulk": bulk,
                "flammability": flammability,
                "beauty": beauty,
                "shootingAccuracyTurret": shooting_acc,
                "size": size,
                "basePowerConsumption": power,
                "constructionSkillPrerequisite": skill_req,
                "terrainAffordanceNeeded": terrain,
                "researchPrerequisites": research_reqs,
                "costList": costs,
            },
            "specialized": specialized,
            "modes": {
                "direct": direct_mode,
                "indirect": indirect_mode,
            },
            "ammunition": ammo_final,
        }

        final_turrets_list.append(turret_entry)

    cat_rank = {c: i for i, c in enumerate(CATEGORY_ORDER)}
    final_turrets_list.sort(
        key=lambda x: (cat_rank.get(x["category"], 99), x["caliberMm"], x["label"])
    )

    output_data = {
        "generatedAt": date.today().isoformat(),
        "categoryOrder": CATEGORY_ORDER,
        "totalTurrets": len(final_turrets_list),
        "turrets": final_turrets_list,
    }

    with open(OUTPUT_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(output_data, f, indent=2)

    print(f"SUCCESS: Extracted {len(final_turrets_list)} turrets to {OUTPUT_JSON_PATH}")

    # Run AMC Layering thumbnail compositor if present and node is available
    compositor_script = os.path.join(SCRIPT_DIR, "composite_thumbnails.mjs")
    if os.path.isfile(compositor_script) and shutil.which("node"):
        print("Running AMC Layering thumbnail compositor...")
        subprocess.run(["node", compositor_script], check=True)


if __name__ == "__main__":
    extract_all_turrets()
