import { ConsciousnessLifecycle } from '../../../src/server/services/consciousness-lifecycle';
import type { ConsciousnessInternals } from '../../../src/server/services/consciousness-internals';

describe('Autonomous thought cycle failures', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') }));
  afterEach(() => jest.useRealTimers());

  it('releases failed cycles and enters protective dormancy after three consecutive failures', async () => {
    const ctx = {
      isRunning: false,
      isPaused: false,
      isProcessingCycle: false,
      emit: jest.fn(),
      saveConsciousnessState: jest.fn(),
      databaseManager: { ensureConnection: jest.fn(), cleanup: jest.fn() },
      energyManager: { getEnergyState: () => ({ available: 80 }) },
      somnia: { getState: () => ({ somatic: { phi: 80 } }) }
    };
    const generateTrigger = jest.fn();
    const lifecycle = new ConsciousnessLifecycle(ctx as unknown as ConsciousnessInternals, {
      getState: jest.fn(),
      thoughtPipeline: {
        generateInternalTrigger: generateTrigger,
        executeAdaptiveThoughtCycle: jest.fn()
      },
      memoryInsight: { generateSOMNIAQualia: jest.fn() },
      sleepService: { performSleepConsolidation: jest.fn() }
    });
    generateTrigger
      .mockRejectedValueOnce(new Error('AI unavailable'))
      .mockRejectedValueOnce(new Error('AI unavailable'))
      .mockResolvedValueOnce(null)
      .mockRejectedValue(new Error('AI unavailable'));

    await lifecycle.start();
    try {
      await jest.advanceTimersByTimeAsync(0);
      expect(ctx.isProcessingCycle).toBe(false);
      expect(ctx.emit.mock.calls.filter(([event]) => event === 'cycleProcessingChanged'))
        .toEqual([
          ['cycleProcessingChanged', { isProcessingCycle: true }],
          ['cycleProcessingChanged', { isProcessingCycle: false }]
        ]);

      await jest.advanceTimersByTimeAsync(120_000);
      expect(generateTrigger).toHaveBeenCalledTimes(5);
      expect(ctx.emit).not.toHaveBeenCalledWith('consciousnessDormant', expect.anything());

      await jest.advanceTimersByTimeAsync(30_000);
      expect(generateTrigger).toHaveBeenCalledTimes(6);
      expect(ctx.emit).toHaveBeenCalledWith('consciousnessDormant', {
        reason: 'ai_connection_failure', timestamp: Date.now()
      });
      expect(ctx.isRunning).toBe(true);
      expect(ctx.isProcessingCycle).toBe(false);
    } finally {
      await lifecycle.stop();
      await jest.runOnlyPendingTimersAsync();
    }
  });
});
