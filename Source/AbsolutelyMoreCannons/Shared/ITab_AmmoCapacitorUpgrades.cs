using System.Collections.Generic;
using System.Linq;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    public class ITab_AmmoCapacitorUpgrades : ITab
    {
        private Vector2 upgradeScrollPos = Vector2.zero;
        private Vector2 moduleScrollPos = Vector2.zero;

        private static readonly Color PanelBgColor = new Color(0.13f, 0.14f, 0.16f, 0.95f);
        private static readonly Color CardBgColor = new Color(0.18f, 0.20f, 0.23f, 0.90f);
        private static readonly Color UnlockedCardColor = new Color(0.16f, 0.34f, 0.22f, 0.85f);
        private static readonly Color NextCardColor = new Color(0.22f, 0.36f, 0.54f, 0.85f);
        private static readonly Color ActiveModuleColor = new Color(0.20f, 0.42f, 0.62f, 0.55f);

        public ITab_AmmoCapacitorUpgrades()
        {
            size = new Vector2(852f, 520f);
            labelKey = "AMC_TabAmmoCapacitorUpgrades";
            tutorTag = "AmmoCapacitorUpgrades";
        }

        public override bool IsVisible
        {
            get
            {
                if (SelThing == null || SelThing.Faction != Faction.OfPlayer) return false;
                return SelThing.TryGetComp<CompAmmoCapacitor>() != null;
            }
        }

        private CompAmmoCapacitor Comp => SelThing?.TryGetComp<CompAmmoCapacitor>();

        protected override void FillTab()
        {
            var comp = Comp;
            if (comp == null) return;

            Text.Font = GameFont.Small;
            Rect mainRect = new Rect(0f, 0f, size.x, size.y).ContractedBy(10f);

            float spacing = 10f;
            // Both panels have the same width.
            float leftWidth = (mainRect.width - spacing) * 0.5f;
            float rightWidth = mainRect.width - leftWidth - spacing;

            Rect leftRect = new Rect(mainRect.x, mainRect.y + 18f, leftWidth, mainRect.height - 18f);
            Rect rightRect = new Rect(leftRect.xMax + spacing, mainRect.y + 18f, rightWidth, mainRect.height - 18f);

            DrawLeftUpgradeLevels(leftRect, comp);
            DrawRightModuleSlot(rightRect, comp);
        }

        private void DrawLeftUpgradeLevels(Rect rect, CompAmmoCapacitor comp)
        {
            Widgets.DrawBoxSolidWithOutline(rect, PanelBgColor, Color.gray);
            Rect inner = rect.ContractedBy(8f);

            int curLv = comp.upgradeLevel;
            int maxLv = comp.MaxUpgradeLevel;

            Widgets.Label(new Rect(inner.x, inner.y, inner.width, 24f),
                "<b>" + "AMC_Capacitor_UpgradesTitle".TranslateExact(curLv, maxLv) + "</b>");

            // Current active stats summary box
            Rect summaryRect = new Rect(inner.x, inner.y + 26f, inner.width, 58f);
            Widgets.DrawBoxSolid(summaryRect, CardBgColor);
            Rect sumInner = summaryRect.ContractedBy(6f);

            float curSpeedMult = comp.CurrentUpgradeSpeedMultiplier;
            float curRebateChance = comp.CurrentRebateChance;
            float curRebatePct = comp.CurrentRebatePercent;
            string lvLabel = comp.CurrentUpgradeDef?.label ?? "AMC_Capacitor_UpgradesBaseTier".Translate().ToString();

            Text.Font = GameFont.Tiny;
            string rebateSummary = curRebateChance > 0f && curRebatePct > 0f
                ? "AMC_Capacitor_UpgradesRebate".TranslateExact((curRebateChance * 100f).ToString("F0"), (curRebatePct * 100f).ToString("F0"))
                : "AMC_Capacitor_UpgradesRebateNone".Translate().ToString();
            Widgets.Label(sumInner,
                "AMC_Capacitor_UpgradesSummary".TranslateExact(lvLabel, (comp.Props.workSpeedFactor * curSpeedMult).ToString("0.##"), ((curSpeedMult - 1f) * 100f).ToString("F0"),
                    comp.MaxTotalStorage, SignedPercent(comp.CombinedStorageMultiplier), rebateSummary));
            Text.Font = GameFont.Small;
            TooltipHandler.TipRegion(summaryRect,
                "AMC_Capacitor_UpgradesSummaryTip".Translate().ToString());

            // Scrollable list of all XML upgrade levels
            Rect listOut = new Rect(inner.x, summaryRect.yMax + 8f, inner.width, inner.height - 100f - 36f);
            var levels = comp.Props.upgradeLevels ?? new List<CapacitorUpgradeLevel>();
            float cardH = 92f;
            Rect viewRect = new Rect(0f, 0f, listOut.width - 16f, Mathf.Max(1, levels.Count) * (cardH + 6f));

            Widgets.BeginScrollView(listOut, ref upgradeScrollPos, viewRect);
            for (int i = 0; i < levels.Count; i++)
            {
                int levelNum = i + 1;
                CapacitorUpgradeLevel lvl = levels[i];
                Rect card = new Rect(0f, i * (cardH + 6f), viewRect.width, cardH);

                bool isUnlocked = curLv >= levelNum;
                bool isNext = curLv + 1 == levelNum;

                Color bg = isUnlocked ? UnlockedCardColor : (isNext ? NextCardColor : CardBgColor);
                Widgets.DrawBoxSolidWithOutline(card, bg, isNext ? Color.cyan : Color.gray);
                Widgets.DrawHighlightIfMouseover(card);
                Rect cInner = card.ContractedBy(6f);

                string statusTag = isUnlocked
                    ? "<color=#88FF88>" + "AMC_Capacitor_UpgradesTagUnlocked".Translate() + "</color>"
                    : (isNext
                        ? (comp.isUpgrading ? "<color=#FFCC66>" + "AMC_Capacitor_UpgradesTagUpgrading".Translate() + "</color>" : "<color=#88DDFF>" + "AMC_Capacitor_UpgradesTagNext".Translate() + "</color>")
                        : "<color=#AAAAAA>" + "AMC_Capacitor_UpgradesTagLocked".Translate() + "</color>");

                Text.Font = GameFont.Tiny;
                Widgets.Label(new Rect(cInner.x, cInner.y, cInner.width, 18f),
                    "<b>" + "AMC_Capacitor_UpgradesLevelTitle".TranslateExact(levelNum, lvl.label) + "</b>  " + statusTag);

                Widgets.Label(new Rect(cInner.x, cInner.y + 18f, cInner.width, 18f),
                    "AMC_Capacitor_UpgradesLevelStats".TranslateExact(((lvl.speedMultiplier - 1f) * 100f).ToString("F0"), ((lvl.storageMultiplier - 1f) * 100f).ToString("F0"), (lvl.rebateChance * 100f).ToString("F0")));

                Widgets.Label(new Rect(cInner.x, cInner.y + 36f, cInner.width, 18f),
                    "AMC_Capacitor_UpgradesLevelSkill".TranslateExact(lvl.minCraftingSkill));

                // Cost breakdown (shows delivered/required when actively upgrading this level, with 2 lines height so 3+ materials wrap cleanly)
                List<string> costStrings = new List<string>();
                if (lvl.costList != null)
                {
                    foreach (var cost in lvl.costList)
                    {
                        if (cost.thingDef == null) continue;
                        if (isNext && comp.isUpgrading)
                        {
                            int delivered = comp.GetUpgradeDelivered(cost.thingDef);
                            string col = delivered >= cost.count ? "#88FF88" : "#FFCC66";
                            costStrings.Add("AMC_Capacitor_UpgradesCostProgress".TranslateExact(cost.thingDef.LabelCap, $"<color={col}>{delivered}/{cost.count}</color>"));
                        }
                        else
                        {
                            costStrings.Add("AMC_Capacitor_CountOf".TranslateExact(cost.count, cost.thingDef.LabelCap));
                        }
                    }
                }
                string costsText = costStrings.Count > 0 ? string.Join("  |  ", costStrings) : "AMC_Capacitor_UpgradesFree".Translate().ToString();
                string costsLine = (isNext && comp.isUpgrading)
                    ? (comp.AreUpgradeMaterialsSatisfied
                        ? "AMC_Capacitor_UpgradesWorkProgress".TranslateExact(((comp.upgradeWorkDone / comp.UpgradeWorkTotal) * 100f).ToString("F0"), costsText)
                        : "AMC_Capacitor_UpgradesDelivered".TranslateExact(costsText))
                    : "AMC_Capacitor_UpgradesRequiredMaterials".TranslateExact(costsText);

                Widgets.Label(new Rect(cInner.x, cInner.y + 54f, cInner.width, 32f), costsLine);
                Text.Font = GameFont.Small;

                string fullCosts = (lvl.costList != null && lvl.costList.Count > 0)
                    ? string.Join("\n", lvl.costList.Where(c => c.thingDef != null).Select(c => "  - " + "AMC_Capacitor_CountOf".TranslateExact(c.count, c.thingDef.LabelCap)))
                    : "  - " + "AMC_Capacitor_UpgradesFree".Translate().ToString();
                TooltipHandler.TipRegion(card,
                    "AMC_Capacitor_UpgradesLevelTip".TranslateExact(levelNum, lvl.label,
                        ((lvl.speedMultiplier - 1f) * 100f).ToString("F0"), (comp.Props.workSpeedFactor * lvl.speedMultiplier).ToString("0.##"),
                        ((lvl.storageMultiplier - 1f) * 100f).ToString("F0"), Mathf.RoundToInt(comp.Props.baseMaxStorage * lvl.storageMultiplier),
                        (lvl.rebateChance * 100f).ToString("F0"), (lvl.materialRebatePercent * 100f).ToString("F0"),
                        lvl.minCraftingSkill, (lvl.workAmount / 60f).ToString("0.#"), lvl.workAmount.ToString("F0"), fullCosts));
            }
            Widgets.EndScrollView();

            // Bottom Upgrade Button
            Rect btnRect = new Rect(inner.x, inner.yMax - 32f, inner.width, 30f);
            if (curLv >= maxLv)
            {
                GUI.enabled = false;
                Widgets.ButtonText(btnRect, "AMC_Capacitor_UpgradesButtonMax".Translate());
                GUI.enabled = true;
            }
            else if (comp.isUpgrading)
            {
                string progText = comp.AreUpgradeMaterialsSatisfied
                    ? "AMC_Capacitor_UpgradesButtonUpgrading".TranslateExact(((comp.upgradeWorkDone / comp.UpgradeWorkTotal) * 100f).ToString("F0"), comp.UpgradeMinCraftingSkill)
                    : "AMC_Capacitor_UpgradesButtonWaiting".Translate().ToString();
                if (Widgets.ButtonText(btnRect, progText))
                {
                    comp.CancelUpgrade();
                    Messages.Message("AMC_Capacitor_UpgradeCancelled".TranslateExact(SelThing.LabelCap), SelThing, MessageTypeDefOf.NeutralEvent);
                }
            }
            else
            {
                var next = comp.NextUpgradeDef;
                string reqSummary = (next?.costList != null && next.costList.Count > 0)
                    ? string.Join(", ", next.costList.Where(c => c.thingDef != null).Select(c => "AMC_Capacitor_UpgradesButtonCost".TranslateExact(c.count, c.thingDef.LabelCap)))
                    : "AMC_Capacitor_UpgradesFree".Translate().ToString();
                string btnLabel = "AMC_Capacitor_UpgradesButtonStart".TranslateExact(reqSummary);

                if (Widgets.ButtonText(btnRect, btnLabel))
                {
                    if (comp.StartUpgrade(out string msg))
                    {
                        Messages.Message(msg, SelThing, MessageTypeDefOf.NeutralEvent);
                    }
                }
                TooltipHandler.TipRegion(btnRect,
                    "AMC_Capacitor_UpgradesButtonStartTip".TranslateExact(reqSummary, next?.minCraftingSkill ?? 6, ((next?.workAmount ?? 2500f) / 60f).ToString("0.#"), curLv + 1));
            }
        }

        private void DrawRightModuleSlot(Rect rect, CompAmmoCapacitor comp)
        {
            Widgets.DrawBoxSolidWithOutline(rect, PanelBgColor, Color.gray);
            Rect inner = rect.ContractedBy(8f);

            Widgets.Label(new Rect(inner.x, inner.y, inner.width, 24f),
                "<b>" + "AMC_Capacitor_ModuleBay".Translate() + "</b>");

            // Current installed module box
            Rect slotRect = new Rect(inner.x, inner.y + 26f, inner.width, 118f);
            Widgets.DrawBoxSolidWithOutline(slotRect, CardBgColor, Color.gray);
            Rect sInner = slotRect.ContractedBy(8f);

            Thing installed = comp.InstalledModule;
            if (installed != null)
            {
                DrawDefIcon(new Rect(sInner.x, sInner.y, 44f, 44f), installed.def);
                Text.Font = GameFont.Tiny;
                Rect titleRect = new Rect(sInner.x + 52f, sInner.y, sInner.width - 52f, 64f);
                Widgets.Label(titleRect,
                    "AMC_Capacitor_ModuleInstalledLine".TranslateExact(installed.def.LabelCap) + "\n" +
                    GetModuleEffectSummary(installed.def));
                Text.Font = GameFont.Small;

                Rect ejectBtn = new Rect(sInner.x, sInner.yMax - 28f, sInner.width, 26f);
                if (Widgets.ButtonText(ejectBtn, "AMC_Capacitor_ModuleEject".Translate()))
                {
                    comp.targetModuleDef = null;
                    comp.EjectInstalledModule();
                    Messages.Message("AMC_Capacitor_ModuleEjected".TranslateExact(SelThing.LabelCap), SelThing, MessageTypeDefOf.NeutralEvent);
                }
            }
            else if (comp.targetModuleDef != null)
            {
                DrawDefIcon(new Rect(sInner.x, sInner.y, 44f, 44f), comp.targetModuleDef);
                Text.Font = GameFont.Tiny;
                Rect titleRect = new Rect(sInner.x + 52f, sInner.y, sInner.width - 52f, 64f);
                Widgets.Label(titleRect,
                    "AMC_Capacitor_ModulePending".TranslateExact(comp.targetModuleDef.LabelCap));
                Text.Font = GameFont.Small;

                Rect cancelBtn = new Rect(sInner.x, sInner.yMax - 28f, sInner.width, 26f);
                if (Widgets.ButtonText(cancelBtn, "AMC_Capacitor_ModuleCancel".Translate()))
                {
                    comp.targetModuleDef = null;
                }
            }
            else
            {
                GUI.color = Color.gray;
                Text.Anchor = TextAnchor.MiddleCenter;
                Widgets.Label(slotRect,
                    "AMC_Capacitor_ModuleNone".Translate());
                Text.Anchor = TextAnchor.UpperLeft;
                GUI.color = Color.white;
            }

            // List of available module definitions in the database
            Widgets.Label(new Rect(inner.x, slotRect.yMax + 10f, inner.width, 22f),
                "<b>" + "AMC_Capacitor_ModuleAvailable".Translate() + "</b>");

            Rect modListOut = new Rect(inner.x, slotRect.yMax + 34f, inner.width, inner.height - slotRect.height - 64f);
            List<ThingDef> allModules = CompAmmoCapacitor.AllModuleDefs;
            float modCardH = 88f;
            const float rowPad = 4f;
            const float btnW = 80f;
            const float btnH = 28f;
            Rect modView = new Rect(0f, 0f, modListOut.width - 16f, Mathf.Max(1, allModules.Count) * (modCardH + 6f));

            Widgets.BeginScrollView(modListOut, ref moduleScrollPos, modView);
            Map map = SelThing?.Map;
            for (int i = 0; i < allModules.Count; i++)
            {
                ThingDef mDef = allModules[i];
                Rect row = new Rect(0f, i * (modCardH + 6f), modView.width, modCardH);

                bool isInstalled = installed != null && installed.def == mDef;
                bool isTargeted = comp.targetModuleDef == mDef;

                Widgets.DrawBoxSolidWithOutline(row, (isInstalled || isTargeted) ? ActiveModuleColor : CardBgColor, Color.gray);
                Widgets.DrawHighlightIfMouseover(row);
                Rect rInner = row.ContractedBy(rowPad);

                // The image is as tall as the row.
                Rect iconRect = new Rect(rInner.x, rInner.y, rInner.height, rInner.height);
                DrawDefIcon(iconRect, mDef);

                // Right column: the info card at the top, the button centred on the row.
                Rect assignBtn = new Rect(rInner.xMax - btnW, rInner.y + (rInner.height - btnH) / 2f, btnW, btnH);
                Widgets.InfoCardButton(rInner.xMax - 24f, rInner.y, mDef);

                int mapCount = map != null ? map.resourceCounter.GetCount(mDef) : 0;
                float textX = iconRect.xMax + 8f;
                Text.Font = GameFont.Tiny;
                Widgets.Label(new Rect(textX, rInner.y, assignBtn.x - 8f - textX, rInner.height),
                    "AMC_Capacitor_ModuleRow".TranslateExact(mDef.LabelCap, mapCount) + "\n" +
                    GetModuleEffectSummary(mDef));
                Text.Font = GameFont.Small;

                TooltipHandler.TipRegion(row,
                    "AMC_Capacitor_ModuleRowTip".TranslateExact(mDef.LabelCap, mDef.description, GetModuleEffectSummary(mDef)));

                if (isInstalled)
                {
                    GUI.enabled = false;
                    Widgets.ButtonText(assignBtn, "AMC_Capacitor_ModuleButtonInstalled".Translate());
                    GUI.enabled = true;
                }
                else if (isTargeted)
                {
                    GUI.enabled = false;
                    Widgets.ButtonText(assignBtn, "AMC_Capacitor_ModuleButtonQueued".Translate());
                    GUI.enabled = true;
                }
                else
                {
                    if (mapCount <= 0)
                    {
                        TooltipHandler.TipRegion(assignBtn, "AMC_Capacitor_ModuleButtonAssignNoneTip".Translate().ToString());
                    }
                    if (Widgets.ButtonText(assignBtn, "AMC_Capacitor_ModuleButtonAssign".Translate()))
                    {
                        comp.targetModuleDef = mDef;
                        if (comp.HasModule && comp.InstalledModule.def != mDef)
                        {
                            comp.EjectInstalledModule();
                        }
                        Messages.Message("AMC_Capacitor_ModuleAssigned".TranslateExact(mDef.LabelCap, SelThing.LabelCap), SelThing, MessageTypeDefOf.NeutralEvent);
                    }
                }
            }
            Widgets.EndScrollView();
        }

        private static string GetModuleEffectSummary(ThingDef moduleDef)
        {
            var ext = moduleDef?.GetModExtension<FabricatorModuleExtension>();
            if (ext == null) return moduleDef?.description ?? "";

            List<string> parts = new List<string>();
            if (Mathf.Abs(ext.matchedSpeedMultiplier - ext.otherSpeedMultiplier) <= 0.001f)
            {
                // The same change for every caliber: one line, no caliber range.
                if (ext.matchedSpeedMultiplier > 1.001f)
                    parts.Add("AMC_Capacitor_ModuleSpeedEffectAll".TranslateExact(
                        "AMC_Capacitor_ModuleFaster".TranslateExact(((ext.matchedSpeedMultiplier - 1f) * 100f).ToString("F0"))));
                else if (ext.matchedSpeedMultiplier < 0.999f)
                    parts.Add("AMC_Capacitor_ModuleSpeedEffectAllSlower".TranslateExact(
                        "AMC_Capacitor_ModuleSlower".TranslateExact(((1f - ext.matchedSpeedMultiplier) * 100f).ToString("F0"))));
            }
            else
            {
                string matchSign = ext.matchedSpeedMultiplier >= 1f
                    ? "AMC_Capacitor_ModuleFaster".TranslateExact(((ext.matchedSpeedMultiplier - 1f) * 100f).ToString("F0"))
                    : "AMC_Capacitor_ModuleSlower".TranslateExact(((1f - ext.matchedSpeedMultiplier) * 100f).ToString("F0"));
                string otherSign = ext.otherSpeedMultiplier >= 1f
                    ? "AMC_Capacitor_ModuleFaster".TranslateExact(((ext.otherSpeedMultiplier - 1f) * 100f).ToString("F0"))
                    : "AMC_Capacitor_ModuleSlower".TranslateExact(((1f - ext.otherSpeedMultiplier) * 100f).ToString("F0"));
                parts.Add("AMC_Capacitor_ModuleSpeedEffect".TranslateExact(("AMC_Capacitor_CaliberTier_" + ext.targetCaliberTier).Translate(), ext.minCaliberMm.ToString("F0"), ext.maxCaliberMm.ToString("F0"), matchSign, otherSign));
            }

            if (Mathf.Abs(ext.storageMultiplier - 1f) > 0.001f)
            {
                string storSign = SignedPercent(ext.storageMultiplier) + "%";
                parts.Add((ext.storageMultiplier >= 1f ? "AMC_Capacitor_ModuleStorageEffect" : "AMC_Capacitor_ModuleStorageEffectLess").TranslateExact(storSign));
            }

            if (ext.extraRebateChance > 0.001f || ext.extraRebatePercent > 0.001f)
            {
                parts.Add("AMC_Capacitor_ModuleRebateEffect".TranslateExact((ext.extraRebateChance * 100f).ToString("F0"), (ext.extraRebatePercent * 100f).ToString("F0")));
            }

            return parts.Count > 0 ? string.Join("\n", parts) : (moduleDef?.description ?? "");
        }

        /// <summary>A multiplier as a percent change with its sign and no "%": 1.5 gives "+50", 0.8 gives "-20".</summary>
        private static string SignedPercent(float multiplier)
        {
            int pct = Mathf.RoundToInt((multiplier - 1f) * 100f);
            return (pct >= 0 ? "+" : "") + pct.ToString();
        }

        private static void DrawDefIcon(Rect rect, ThingDef def)
        {
            if (def == null) return;
            Texture2D icon = def.uiIcon;
            if (icon != null && icon != BaseContent.BadTex)
            {
                Color prev = GUI.color;
                GUI.color = def.uiIconColor;
                GUI.DrawTexture(rect, icon, ScaleMode.ScaleToFit);
                GUI.color = prev;
            }
        }
    }
}
