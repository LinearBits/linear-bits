/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { SIMULATOR_STACK, defaultSimulatorParams } from '../simulatorStack';
import { SimulatorEngine } from './SimulatorEngine';

afterEach(cleanup);

describe('SimulatorEngine', () => {
  it.each(SIMULATOR_STACK.map((spec) => [spec.id, spec] as const))(
    'draws a stage for %s',
    (_id, spec) => {
      const { container } = render(
        <SimulatorEngine spec={spec} values={defaultSimulatorParams(spec)} />,
      );
      expect(container.querySelector('svg')).toBeTruthy();
      expect(container.textContent).not.toMatch(/NaN|undefined/);
    },
  );
});
