import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Shell } from '../layout/Shell';
import { rolesConfig, type RoleName } from '../layout/roles.config';

describe('Shell config-driven rendering', () => {
  const roles: RoleName[] = ['planner', 'field', 'auditor'];

  for (const role of roles) {
    it(`renders visible panels configured for role "${role}"`, () => {
      render(<Shell role={role} tick={7} />);
      expect(screen.getByTestId(`shell-${role}`)).toBeInTheDocument();
      expect(screen.getAllByText('MOCK DATA').length).toBeGreaterThan(0);
      expect(screen.getByTestId('mock-tick')).toHaveTextContent('7');

      const config = rolesConfig[role];
      for (const region of Object.values(config.regions)) {
        if (region.visible) {
          for (const placement of region.panels) {
            expect(screen.getByTestId(`panel-${placement.id}`)).toBeInTheDocument();
          }
        } else {
          for (const placement of region.panels) {
            expect(screen.queryByTestId(`panel-${placement.id}`)).not.toBeInTheDocument();
          }
        }
      }
    });
  }
});
