import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPanelShownFromLayout, panelShownNow, toggleThreadsPanel } from './.build/panelToggle.mjs';

const OURS = 'communicado/panel';
const recorder = (selected, shown, { noGetSelected, noGetShown } = {}) => {
  const calls = [];
  return {
    calls,
    getSelectedPanel: noGetSelected ? undefined : () => selected,
    getIsPanelShown: noGetShown ? undefined : () => shown,
    setSelectedPanel: (id) => calls.push(`select:${id}`),
    togglePanel: (t) => calls.push(`toggle:${t}`),
  };
};
const OPEN = [`select:${OURS}`, 'toggle:true'];

describe('toggleThreadsPanel', () => {
  for (const [name, selected, shown, opts, expected] of [
    ['another panel shown: switches to ours', 'controls/panel', true, {}, OPEN],
    ['ours shown: closes', OURS, true, {}, ['toggle:false']],
    ['ours selected but hidden: opens', OURS, false, {}, OPEN],
    ['nothing selected: opens', undefined, true, {}, OPEN],
    ['no getIsPanelShown: opens', OURS, true, { noGetShown: true }, OPEN],
    ['no getSelectedPanel: opens', OURS, true, { noGetSelected: true }, OPEN],
  ]) {
    it(name, () => {
      const api = recorder(selected, shown, opts);
      toggleThreadsPanel(api, OURS);
      assert.deepEqual(api.calls, expected);
    });
  }
});

describe('panel visibility', () => {
  it('only the current dock axis counts', () => {
    assert.equal(isPanelShownFromLayout({ bottomPanelHeight: 300, rightPanelWidth: 0, panelPosition: 'bottom' }), true);
    assert.equal(isPanelShownFromLayout({ bottomPanelHeight: 0, rightPanelWidth: 260, panelPosition: 'bottom' }), false);
    assert.equal(isPanelShownFromLayout({ bottomPanelHeight: 300 }), true);
    assert.equal(isPanelShownFromLayout({ bottomPanelHeight: 0, rightPanelWidth: 260, panelPosition: 'right' }), true);
    assert.equal(isPanelShownFromLayout({ bottomPanelHeight: 400, rightPanelWidth: 0, panelPosition: 'right' }), false);
    assert.equal(isPanelShownFromLayout(undefined), false);
    assert.equal(isPanelShownFromLayout({}), false);
  });

  it('prefers the runtime answer and falls back to the layout rule', () => {
    assert.equal(panelShownNow({ getIsPanelShown: () => true }, { bottomPanelHeight: 0 }), true);
    assert.equal(panelShownNow({ getIsPanelShown: () => false }, { bottomPanelHeight: 400 }), false);
    assert.equal(panelShownNow({}, { bottomPanelHeight: 400 }), true);
    assert.equal(panelShownNow({}, { bottomPanelHeight: 0, rightPanelWidth: 300, panelPosition: 'bottom' }), false);
    assert.equal(panelShownNow({}, undefined), false);
  });
});
