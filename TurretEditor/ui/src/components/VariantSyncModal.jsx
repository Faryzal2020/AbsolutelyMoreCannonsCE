import React from 'react';
import { Modal, Button, Icon, Pill, Section } from './ui.jsx';
import { api } from '../api.js';

function formatVal(item, val, gateOpen) {
  if (!gateOpen && !item.isToggle && item.key !== 'costs') {
    return '— (comp disabled)';
  }
  if (item.key === 'costs') {
    if (!Array.isArray(val) || val.length === 0) return '— (no costList)';
    return val.map((c) => `${c.thingDef} ×${c.count}`).join(', ');
  }
  if (item.type === 'bool' || item.isToggle) {
    return val ? 'true' : 'false';
  }
  if (val === null || val === undefined || val === '') {
    return '— (unset)';
  }
  return String(val);
}

/**
 * Manned (Side A) <-> Unmanned (Side B) Variant Mismatch Analyzer & Sync Modal.
 *
 * Checkbox rule per row:
 *   - Check A and NOT B -> Copy A (Manned) value to B (Unmanned)
 *   - Check B and NOT A -> Copy B (Unmanned) value to A (Manned)
 *   - Check BOTH or NEITHER -> Keep both A and B unchanged
 */
export default function VariantSyncModal({
  defName,
  onSelectDef,
  onApplySync,
  onEdit,
  onDiff,
  onClose,
}) {
  const [pairs, setPairs] = React.useState([]);
  const [report, setReport] = React.useState(null);
  const [includeBalance, setIncludeBalance] = React.useState(false);
  const [includeMatching, setIncludeMatching] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [checks, setChecks] = React.useState({}); // { [key]: { checkA: bool, checkB: bool } }
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const loadData = React.useCallback(async (targetDef, opts) => {
    setLoading(true);
    setError('');
    try {
      const [pairRes, analysisRes] = await Promise.all([
        api.variantPairs(),
        api.variantAnalysis(targetDef, opts),
      ]);
      setPairs(pairRes.pairs || []);
      setReport(analysisRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setChecks({});
    loadData(defName, { includeBalance, includeMatching });
  }, [defName, includeBalance, includeMatching, loadData]);

  const visibleGroups = React.useMemo(() => {
    if (!report?.groups) return [];
    const q = search.trim().toLowerCase();
    if (!q) return report.groups;
    return report.groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => [
          item.label, item.key, item.xmlPath, item.doc,
          formatVal(item, item.valueA, item.gateOpenA),
          formatVal(item, item.valueB, item.gateOpenB),
        ].some((s) => String(s || '').toLowerCase().includes(q))),
      }))
      .filter((g) => g.items.length > 0);
  }, [report, search]);

  const allVisibleItems = React.useMemo(
    () => visibleGroups.flatMap((g) => g.items),
    [visibleGroups],
  );

  const toggleBox = (item, side, checked) => {
    setChecks((prev) => {
      const cur = prev[item.key] || { checkA: false, checkB: false };
      const nextEntry = side === 'A'
        ? { ...cur, checkA: checked }
        : { ...cur, checkB: checked };
      const next = { ...prev, [item.key]: nextEntry };

      // Convenience: if enabling a parent component toggle exclusively from one
      // side onto a side where it was disabled, also select its unchosen child rows.
      if (item.isToggle && checked) {
        const onlyA = nextEntry.checkA && !nextEntry.checkB && item.valueA && !item.valueB;
        const onlyB = !nextEntry.checkA && nextEntry.checkB && item.valueB && !item.valueA;
        if (onlyA || onlyB) {
          for (const child of (report?.items || [])) {
            if (child.gate !== item.key || child.same) continue;
            const cState = next[child.key] || { checkA: false, checkB: false };
            if (!cState.checkA && !cState.checkB) {
              next[child.key] = onlyA
                ? { checkA: true, checkB: false }
                : { checkA: false, checkB: true };
            }
          }
        }
      }

      return next;
    });
  };

  const selectBulk = (items, mode) => {
    setChecks((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (mode === 'clear') {
          delete next[item.key];
        } else if (!item.same) {
          next[item.key] = mode === 'A'
            ? { checkA: true, checkB: false }
            : { checkA: false, checkB: true };
        }
      }
      return next;
    });
  };

  // Compute pending directional transfers across all loaded items
  const { selections, toBCount, toACount, bothCheckedCount } = React.useMemo(() => {
    const list = [];
    let toB = 0;
    let toA = 0;
    let both = 0;
    for (const item of (report?.items || [])) {
      const st = checks[item.key];
      if (!st) continue;
      const a = Boolean(st.checkA);
      const b = Boolean(st.checkB);
      if (a && !b && !item.same) {
        toB++;
        list.push({ key: item.key, checkA: true, checkB: false });
      } else if (!a && b && !item.same) {
        toA++;
        list.push({ key: item.key, checkA: false, checkB: true });
      } else if (a && b) {
        both++;
        list.push({ key: item.key, checkA: true, checkB: true });
      }
    }
    return { selections: list, toBCount: toB, toACount: toA, bothCheckedCount: both };
  }, [report, checks]);

  const actionableCount = toBCount + toACount;

  const runApply = async (closeAfter = false) => {
    if (!report || actionableCount === 0) return;
    setSaving(true);
    try {
      const ok = await onApplySync(report.manned.defName, selections);
      if (ok) {
        if (closeAfter) {
          onClose();
          return;
        }
        setChecks({});
        await loadData(report.manned.defName, { includeBalance, includeMatching });
      }
    } finally {
      setSaving(false);
    }
  };

  const manned = report?.manned;
  const unmanned = report?.unmanned;
  const hasDualMode = Boolean(report?.directPairDef && report?.indirectPairDef);
  const currentPairKey = manned?.defName || defName;

  return (
    <Modal
      title="Manned ↔ Unmanned Variant Mismatch Analyzer"
      subtitle={manned && unmanned
        ? `A (Manned): ${manned.defName}  ↔  B (Unmanned): ${unmanned.defName}`
        : defName}
      onClose={onClose}
      headExtra={
        pairs.length > 0 && (
          <select
            value={currentPairKey}
            onChange={(e) => onSelectDef(e.target.value)}
            style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid var(--line-strong)', maxWidth: 360 }}
            aria-label="Choose a Manned/Unmanned turret pair"
          >
            {pairs.map((p) => (
              <option key={p.mannedDefName} value={p.mannedDefName}>
                {p.mannedLabel} ({p.mode === 'indirect' ? 'Indirect' : 'Direct'}) — {p.sharedMismatchCount} mismatch{p.sharedMismatchCount === 1 ? '' : 'es'}
              </option>
            ))}
          </select>
        )
      }
      footer={
        <>
          <span className="muted">
            {actionableCount > 0
              ? `${actionableCount} change(s) ready: ${toBCount} A → B (to Unmanned), ${toACount} B → A (to Manned)${bothCheckedCount ? ` · ${bothCheckedCount} both-checked (ignored)` : ''}.`
              : bothCheckedCount > 0
                ? `${bothCheckedCount} row(s) have both A & B checked — neither side will be modified.`
                : 'Check A only (copy Manned → Unmanned) or B only (copy Unmanned → Manned). Checking both or neither leaves values unchanged.'}
          </span>
          <span className="spacer" />
          <Button onClick={onClose}>Close</Button>
          <Button
            icon="check"
            disabled={actionableCount === 0 || saving}
            onClick={() => runApply(false)}
          >
            {saving ? 'Applying…' : `Apply (${actionableCount})`}
          </Button>
          <Button
            variant="primary"
            icon="check"
            disabled={actionableCount === 0 || saving}
            onClick={() => runApply(true)}
          >
            {saving ? 'Applying…' : 'Apply & Close'}
          </Button>
        </>
      }
    >
      {hasDualMode && (
        <div className="tabs" style={{ paddingTop: 8 }}>
          <button
            type="button"
            aria-selected={report.mode === 'direct'}
            onClick={() => onSelectDef(report.directPairDef)}
          >
            <Icon name="target" /> Direct Mode Pair
          </button>
          <button
            type="button"
            aria-selected={report.mode === 'indirect'}
            onClick={() => onSelectDef(report.indirectPairDef)}
          >
            <Icon name="globe" /> Indirect Mode Pair
          </button>
        </div>
      )}

      <div className="modal-body">
        {error && <div className="note danger" style={{ marginBottom: 12 }}>{error}</div>}
        {loading && !report && <div className="empty">Analyzing Manned ↔ Unmanned parameter mismatches…</div>}

        {report && (
          <>
            {/* Top variant cards */}
            <div className="diff-grid" style={{ marginBottom: 12 }}>
              <div className="section blue" style={{ marginBottom: 0, padding: '10px 13px' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <div className="cell-title">Side A · Manned — {manned.label}</div>
                    <div className="cell-sub">{manned.defName} · {manned.weaponDefName}</div>
                  </div>
                  <div className="row" style={{ gap: 5 }}>
                    {manned.modified && <Pill tone="rose">Edited</Pill>}
                    {onEdit && <Button small icon="edit" onClick={() => onEdit(manned.defName)}>Edit A</Button>}
                    {onDiff && <Button small icon="diff" onClick={() => onDiff(manned.defName)}>XML A</Button>}
                  </div>
                </div>
              </div>

              <div className="section lilac" style={{ marginBottom: 0, padding: '10px 13px' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <div className="cell-title">Side B · Unmanned — {unmanned.label}</div>
                    <div className="cell-sub">{unmanned.defName} · {unmanned.weaponDefName}</div>
                  </div>
                  <div className="row" style={{ gap: 5 }}>
                    {unmanned.modified && <Pill tone="rose">Edited</Pill>}
                    {onEdit && <Button small icon="edit" onClick={() => onEdit(unmanned.defName)}>Edit B</Button>}
                    {onDiff && <Button small icon="diff" onClick={() => onDiff(unmanned.defName)}>XML B</Button>}
                  </div>
                </div>
              </div>
            </div>

            {/* Rules + Filters + Bulk Actions */}
            <div className="note info" style={{ marginBottom: 12 }}>
              <strong>Selection Rule:</strong> Check <strong>A (Manned)</strong> only to copy A’s value into B · Check <strong>B (Unmanned)</strong> only to copy B’s value into A · If <strong>both</strong> or <strong>neither</strong> are checked, neither turret is changed.
            </div>

            <div className="toolbar" style={{ marginBottom: 13 }}>
              <div className="search" style={{ minWidth: 200, maxWidth: 280, padding: '5px 10px' }}>
                <Icon name="search" />
                <input
                  type="text"
                  placeholder="Filter parameters…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <Pill tone={report.summary.sharedMismatchCount ? 'rose' : 'mint'}>
                {report.summary.sharedMismatchCount} shared mismatch{report.summary.sharedMismatchCount === 1 ? '' : 'es'}
              </Pill>
              <Pill tone="mint">{report.summary.sharedMatchCount} matching</Pill>

              <label className="tex-check" style={{ marginLeft: 4 }}>
                <input
                  type="checkbox"
                  checked={includeBalance}
                  onChange={(e) => setIncludeBalance(e.target.checked)}
                />
                <span>Include Balance / FCS ({report.summary.balanceMismatchCount})</span>
              </label>

              <label className="tex-check">
                <input
                  type="checkbox"
                  checked={includeMatching}
                  onChange={(e) => setIncludeMatching(e.target.checked)}
                />
                <span>Show Matching</span>
              </label>

              <span className="spacer" />

              <Button
                small
                disabled={!allVisibleItems.some((i) => !i.same)}
                onClick={() => selectBulk(allVisibleItems, 'A')}
                title="Check Side A (Manned) and uncheck Side B on all visible mismatched rows"
              >
                Check All A (A → B)
              </Button>
              <Button
                small
                disabled={!allVisibleItems.some((i) => !i.same)}
                onClick={() => selectBulk(allVisibleItems, 'B')}
                title="Check Side B (Unmanned) and uncheck Side A on all visible mismatched rows"
              >
                Check All B (B → A)
              </Button>
              <Button
                small
                disabled={Object.keys(checks).length === 0}
                onClick={() => setChecks({})}
              >
                Clear Checks
              </Button>
            </div>

            {visibleGroups.length === 0 ? (
              <div className="note good">
                {report.summary.sharedMismatchCount === 0
                  ? 'All shared physical, visual, smoke, and ballistic parameters match between Manned (A) and Unmanned (B)!'
                  : 'No parameters match the current search filter.'}
              </div>
            ) : (
              visibleGroups.map((group) => {
                const hasMismatches = group.items.some((i) => !i.same);
                return (
                  <Section
                    key={group.id}
                    title={`${group.label} (${group.items.length})`}
                    tone={group.tone}
                    aside={hasMismatches && (
                      <div className="row" style={{ gap: 5, textTransform: 'none', letterSpacing: 0 }}>
                        <Button small onClick={() => selectBulk(group.items, 'A')}>All A → B</Button>
                        <Button small onClick={() => selectBulk(group.items, 'B')}>All B → A</Button>
                        <Button small variant="ghost" onClick={() => selectBulk(group.items, 'clear')}>Clear</Button>
                      </div>
                    )}
                  >
                    <table className="vsync-table">
                      <thead>
                        <tr>
                          <th style={{ width: '28%' }}>Parameter</th>
                          <th style={{ width: '31%' }}>A · Manned ({manned.label})</th>
                          <th className="vsync-dir-col">Result</th>
                          <th style={{ width: '31%' }}>B · Unmanned ({unmanned.label})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => {
                          const st = checks[item.key] || { checkA: false, checkB: false };
                          const aChecked = Boolean(st.checkA);
                          const bChecked = Boolean(st.checkB);
                          const copyAtoB = aChecked && !bChecked && !item.same;
                          const copyBtoA = !aChecked && bChecked && !item.same;
                          const bothChecked = aChecked && bChecked;

                          const textA = formatVal(item, item.valueA, item.gateOpenA);
                          const textB = formatVal(item, item.valueB, item.gateOpenB);

                          const clsA = [
                            'vsync-choice',
                            copyAtoB ? 'is-source-a' : '',
                            copyBtoA ? 'is-target' : '',
                            bothChecked ? 'is-both-checked' : '',
                          ].filter(Boolean).join(' ');

                          const clsB = [
                            'vsync-choice',
                            copyBtoA ? 'is-source-b' : '',
                            copyAtoB ? 'is-target' : '',
                            bothChecked ? 'is-both-checked' : '',
                          ].filter(Boolean).join(' ');

                          return (
                            <tr key={item.key}>
                              <td>
                                <div className="vsync-param">
                                  <div className="vsync-param-title">
                                    <span>{item.label}</span>
                                    <Pill tone={item.doc === 'weapon' ? 'lilac' : 'blue'}>
                                      {item.doc === 'weapon' ? 'Gun' : 'Building'}
                                    </Pill>
                                    {item.tier === 'balance' && <Pill tone="butter">Balance</Pill>}
                                    {item.same && <Pill tone="mint">Match</Pill>}
                                  </div>
                                  <div className="vsync-param-path" title={item.xmlPath}>
                                    {item.key} · {item.xmlPath}
                                  </div>
                                </div>
                              </td>

                              <td>
                                <label className={clsA}>
                                  <input
                                    type="checkbox"
                                    checked={aChecked}
                                    disabled={item.same}
                                    onChange={(e) => toggleBox(item, 'A', e.target.checked)}
                                    aria-label={`Use Manned (A) value for ${item.label}`}
                                  />
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className={`vsync-val${copyBtoA ? ' old' : ''}`}>{textA}</div>
                                    {copyBtoA && (
                                      <div className="vsync-preview">→ {textB}</div>
                                    )}
                                  </div>
                                  {copyAtoB && <Pill tone="blue">Source</Pill>}
                                </label>
                              </td>

                              <td className="vsync-dir-col">
                                {item.same ? (
                                  <Pill tone="mint">Identical</Pill>
                                ) : copyAtoB ? (
                                  <Pill tone="blue" title="Manned value will be copied to Unmanned">A → B</Pill>
                                ) : copyBtoA ? (
                                  <Pill tone="lilac" title="Unmanned value will be copied to Manned">A ← B</Pill>
                                ) : bothChecked ? (
                                  <Pill title="Both checked: neither side will be changed">Keep both</Pill>
                                ) : (
                                  <span className="muted" style={{ fontSize: 11.5 }}>Unchanged</span>
                                )}
                              </td>

                              <td>
                                <label className={clsB}>
                                  <input
                                    type="checkbox"
                                    checked={bChecked}
                                    disabled={item.same}
                                    onChange={(e) => toggleBox(item, 'B', e.target.checked)}
                                    aria-label={`Use Unmanned (B) value for ${item.label}`}
                                  />
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className={`vsync-val${copyAtoB ? ' old' : ''}`}>{textB}</div>
                                    {copyAtoB && (
                                      <div className="vsync-preview">→ {textA}</div>
                                    )}
                                  </div>
                                  {copyBtoA && <Pill tone="lilac">Source</Pill>}
                                </label>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </Section>
                );
              })
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
