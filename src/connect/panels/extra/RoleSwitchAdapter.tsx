import { RoleSwitch } from '../../../ui/panels/extra/role-switch/RoleSwitch';
import { connectRuntime } from '../../runtime';

export function RoleSwitchAdapter() {
  const role = connectRuntime.store.useStore((s) => s.role.active);
  return (
    <RoleSwitch
      value={role}
      onChange={(next) => connectRuntime.store.useStore.getState().setRole(next)}
    />
  );
}
