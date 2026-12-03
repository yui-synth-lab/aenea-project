/**
 * Energy Management Tests - Minimal Implementation Tests
 */

import { EnergyManager, getEnergyManager, resetEnergyManager } from '../../src/utils/energy-management';

describe('EnergyManager', () => {
  let energyManager: EnergyManager;

  beforeEach(() => {
    resetEnergyManager();
    energyManager = getEnergyManager();
  });

  afterAll(() => {
    resetEnergyManager();
  });

  describe('Initialization', () => {
    test('should initialize with default energy', () => {
      const state = energyManager.getEnergyState();
      expect(state).toBeDefined();
      expect(state.total).toBeGreaterThan(0);
      expect(state.available).toBeGreaterThan(0);
    });

    test('should have valid efficiency', () => {
      const state = energyManager.getEnergyState();
      expect(state.efficiency).toBeGreaterThan(0);
      expect(state.efficiency).toBeLessThanOrEqual(1);
    });
  });

  describe('Energy Operations', () => {
    test('should consume energy for activities', async () => {
      const result = await energyManager.consumeEnergy(10, 'thinking');
      expect(typeof result).toBe('boolean');
    });

    test('should check energy sufficiency', () => {
      const sufficient = energyManager.isEnergySufficient(5);
      expect(typeof sufficient).toBe('boolean');
    });

    test('should recharge energy', async () => {
      await energyManager.consumeEnergy(20, 'thinking');
      expect(() => energyManager.rechargeEnergy(10)).not.toThrow();
    });

    test('should reset energy', async () => {
      await energyManager.consumeEnergy(30, 'thinking');
      energyManager.resetEnergy();
      const state = energyManager.getEnergyState();
      expect(state.available).toBeGreaterThan(0);
    });
  });

  describe('Energy Levels', () => {
    test('should report energy level', () => {
      const level = energyManager.getEnergyLevel();
      expect(['critical', 'low', 'moderate', 'high', 'maximum']).toContain(level);
    });
  });

  describe('Singleton Pattern', () => {
    test('should return same instance', () => {
      const instance1 = getEnergyManager();
      const instance2 = getEnergyManager();
      expect(instance1).toBe(instance2);
    });

    test('should reset and create new instance', async () => {
      const instance1 = getEnergyManager();
      await instance1.consumeEnergy(20, 'test');

      resetEnergyManager();
      const instance2 = getEnergyManager();

      expect(instance2.getEnergyState().available).toBeGreaterThan(instance1.getEnergyState().available);
    });
  });
});

describe('Energy reservations', () => {
  it('preserves the reserve floor and clears a reservation without refunding it', () => {
    jest.useFakeTimers({ now: new Date(2026, 0, 1, 12) });
    const energy = new EnergyManager(10);

    try {
      expect(energy.reserveEnergy(6, 'thought cycle')).toBe(false);
      expect(energy.getEnergyState()).toMatchObject({ available: 10, reserved: 0 });

      expect(energy.reserveEnergy(5, 'thought cycle')).toBe(true);
      expect(energy.getEnergyState()).toMatchObject({ available: 5, reserved: 5 });

      expect(energy.releaseReservedEnergy()).toBe(5);
      expect(energy.getEnergyState()).toMatchObject({ available: 5, reserved: 0 });
    } finally {
      energy.cleanup();
      jest.useRealTimers();
    }
  });
});
