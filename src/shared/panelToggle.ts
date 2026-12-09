/** Threads-panel toggle shared by the toolbar button, the manager hotkey and the preview hotkey. */

/** The subset of Storybook's manager API the toggle needs. */
export interface PanelToggleApi {
  getSelectedPanel?: () => string | undefined;
  getIsPanelShown?: () => boolean;
  setSelectedPanel: (id: string) => void;
  togglePanel: (toggled?: boolean) => void;
}

export interface PanelLayoutState {
  bottomPanelHeight?: number;
  rightPanelWidth?: number;
  panelPosition?: string;
}

/** Storybook's own rule: only the axis of the current dock counts. */
export function isPanelShownFromLayout(layout: PanelLayoutState | null | undefined): boolean {
  const pos = layout?.panelPosition ?? 'bottom';
  return pos === 'right' ? (layout?.rightPanelWidth ?? 0) > 0 : (layout?.bottomPanelHeight ?? 0) > 0;
}

export function panelShownNow(api: Pick<PanelToggleApi, 'getIsPanelShown'>, layout: PanelLayoutState | null | undefined): boolean {
  return api.getIsPanelShown?.() ?? isPanelShownFromLayout(layout);
}

/**
 * Closes only when our panel is both selected and shown; otherwise selects ours
 * and opens, so another addon's panel is switched away from, never closed.
 * Without getIsPanelShown it assumes hidden: an extra open beats a dead button.
 */
export function toggleThreadsPanel(api: PanelToggleApi, panelId: string): void {
  const mine = api.getSelectedPanel?.() === panelId;
  const shown = api.getIsPanelShown?.() ?? false;
  if (mine && shown) {
    api.togglePanel(false);
  } else {
    api.setSelectedPanel(panelId);
    api.togglePanel(true);
  }
}
