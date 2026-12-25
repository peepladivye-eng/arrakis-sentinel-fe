import { keymapConfig } from '../../../../config/keymap.config';

const bindingByAction = new Map<string, string>(
  keymapConfig.map((binding) => [binding.action, binding.key]),
);

export function getShortcutKey(action: string): string {
  return bindingByAction.get(action) ?? '';
}

export function getShortcutDescription(action: string): string {
  const match = keymapConfig.find((binding) => binding.action === action);
  return match?.description ?? '';
}
