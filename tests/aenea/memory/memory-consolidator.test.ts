import { MemoryConsolidator } from '../../../src/aenea/memory/memory-consolidator';

describe('MemoryConsolidator job lifecycle', () => {
  beforeEach(() => jest.useFakeTimers({ now: 1_800_000_000_000 }));
  afterEach(() => jest.useRealTimers());

  it('records a read failure and allows a later run to complete', async () => {
    const db = {
      getSignificantThoughts: jest.fn().mockImplementationOnce(() => {
        throw new Error('read failed');
      }).mockReturnValue([]),
      getRecentSignificantThoughts: jest.fn(),
      getOldSignificantThoughts: jest.fn(),
      deleteSignificantThoughts: jest.fn(),
      getHighDissonanceCycles: jest.fn(),
      getCoreBeliefs: jest.fn().mockReturnValue([]),
      getTopCoreBeliefs: jest.fn(),
      createCoreBelief: jest.fn(),
      reinforceCoreBelief: jest.fn(),
      incrementBeliefContradiction: jest.fn(),
      deleteCoreBelief: jest.fn(),
      updateBeliefAgentAffinity: jest.fn(),
      recordConsolidationJob: jest.fn().mockReturnValueOnce(1).mockReturnValueOnce(2),
      updateConsolidationJob: jest.fn()
    };
    const consolidator = new MemoryConsolidator(db);

    await expect(consolidator.consolidate()).rejects.toThrow('read failed');
    expect(db.updateConsolidationJob).toHaveBeenNthCalledWith(1, 1, 'failed', 0, 0, 0, 0, 'read failed');

    await expect(consolidator.consolidate()).resolves.toMatchObject({
      beliefs_created: 0, beliefs_updated: 0, thoughts_processed: 0
    });
    expect(db.recordConsolidationJob).toHaveBeenCalledTimes(2);
    expect(db.updateConsolidationJob).toHaveBeenNthCalledWith(2, 2, 'completed', 0, 0, 0, 0, undefined);
    expect(db.createCoreBelief).not.toHaveBeenCalled();
  });
});
