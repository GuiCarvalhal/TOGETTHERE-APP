import { describe, it, expect } from 'vitest';
import { canSeeAgent } from '../gatheringHelpers';

// Agente is the plan/intelligence layer: the read-only idea board lives there,
// so viewers must be able to open the tab (the concierge inside stays
// participant-only).
describe('Agente access by role', () => {
  it('lets every gathering role open Agente', () => {
    expect(canSeeAgent('owner')).toBe(true);
    expect(canSeeAgent('admin')).toBe(true);
    expect(canSeeAgent('member')).toBe(true);
    expect(canSeeAgent('viewer')).toBe(true);
  });

  it('still hides Agente when there is no role at all', () => {
    expect(canSeeAgent(undefined)).toBe(false);
  });
});