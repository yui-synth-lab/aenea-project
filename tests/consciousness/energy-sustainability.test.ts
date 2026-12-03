import { EnergyManager } from '../../src/utils/energy-management';

describe('Energy sustainability', () => {
  let energy: EnergyManager;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 0, 1, 12) });
    energy = new EnergyManager(8);
  });

  afterEach(() => {
    energy.cleanup();
    jest.useRealTimers();
  });

  it('rejects an unaffordable operation without changing the energy state', async () => {
    const before = energy.getEnergyState();

    await expect(energy.consumeEnergy(8.1, 'thought')).resolves.toBe(false);
    expect(energy.getEnergyState()).toEqual(before);
  });

  it('waits until a recharge covers both the operation and the minimum reserve', async () => {
    const settled = jest.fn();
    void energy.waitForEnergy(4, 500).then(settled);

    energy.rechargeEnergy(0.5);
    await jest.advanceTimersByTimeAsync(100);
    expect(settled).not.toHaveBeenCalled();

    energy.rechargeEnergy(0.5);
    await jest.advanceTimersByTimeAsync(100);
    expect(settled).toHaveBeenCalledWith(true);
  });

  it('returns false at the deadline if the reserve is still insufficient', async () => {
    const settled = jest.fn();
    void energy.waitForEnergy(4, 300).then(settled);

    await jest.advanceTimersByTimeAsync(299);
    expect(settled).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledWith(false);
  });
});
