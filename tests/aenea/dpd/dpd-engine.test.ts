import { DPDEngine } from '../../../src/aenea/core/dpd-engine';
import type { DPDScores } from '../../../src/types/dpd-types';

describe('DPDEngine weight updates', () => {
  const now = 1_800_000_000_000;
  const scores: DPDScores = {
    empathy: 0.7,
    coherence: 0.7,
    dissonance: 0.5,
    weightedTotal: 0.6,
    timestamp: now,
    context: {}
  };

  beforeEach(() => jest.useFakeTimers({ now }));
  afterEach(() => jest.useRealTimers());

  it.each([
    {
      initial: { empathy: 0.70, coherence: 0.15, dissonance: 0.15 },
      observed: { empathy: 0, coherence: 1, dissonance: 1 },
      expected: { empathy: 0.70, coherence: 0.15, dissonance: 0.15 }
    },
    {
      initial: { empathy: 0.33, coherence: 0.33, dissonance: 0.34 },
      observed: { empathy: 1, coherence: 1, dissonance: 1 },
      expected: { empathy: 0.331, coherence: 0.331, dissonance: 0.339 }
    }
  ])('clamps before normalizing and rounds to three decimals (%#)', async ({ initial, observed, expected }) => {
    const engine = new DPDEngine({ ...initial, timestamp: now - 1, version: 2 });

    await engine.updateWeights({ ...scores, ...observed });

    const weights = engine.getCurrentWeights();
    expect(weights).toEqual({ ...expected, timestamp: now, version: 3 });
    const total = weights.empathy + weights.coherence + weights.dissonance;
    expect(Math.abs(total - 1)).toBeLessThanOrEqual(0.001 + Number.EPSILON);
  });
});
