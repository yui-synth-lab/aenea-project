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

  it('calls incrementBeliefContradiction during consolidate when a thought contradicts an existing belief (Issue #31)', async () => {
    const existingBelief = {
      id: 42,
      belief_content: '意識は単一の物質から生まれるではない',
      category: 'consciousness',
      confidence: 0.8,
      strength: 0.7,
      source_thoughts: [],
      first_formed: 1_700_000_000_000,
      last_reinforced: 1_700_000_000_000,
      reinforcement_count: 1,
      contradiction_count: 0,
      agent_affinity: {},
      created_at: '',
      updated_at: ''
    };
    const db = {
      getSignificantThoughts: jest.fn().mockReturnValue([
        {
          id: 'thought_contra_1',
          thought_content: '意識は単一の物質から生まれるである',
          confidence: 0.9,
          significance_score: 0.9,
          agent_id: 'theoria',
          category: 'consciousness',
          timestamp: 1_800_000_000_000,
          created_at: ''
        },
        {
          id: 'thought_unrelated_1',
          thought_content: '今日は天気だが問題ないだけ',
          confidence: 0.9,
          significance_score: 0.9,
          agent_id: 'pathia',
          category: 'general',
          timestamp: 1_800_000_000_000,
          created_at: ''
        }
      ]),
      getRecentSignificantThoughts: jest.fn(),
      getOldSignificantThoughts: jest.fn(),
      deleteSignificantThoughts: jest.fn(),
      getHighDissonanceCycles: jest.fn(),
      getCoreBeliefs: jest.fn().mockReturnValue([existingBelief]),
      getTopCoreBeliefs: jest.fn(),
      createCoreBelief: jest.fn(),
      reinforceCoreBelief: jest.fn(),
      incrementBeliefContradiction: jest.fn(),
      deleteCoreBelief: jest.fn(),
      updateBeliefAgentAffinity: jest.fn(),
      recordConsolidationJob: jest.fn().mockReturnValue(1),
      updateConsolidationJob: jest.fn()
    };
    const consolidator = new MemoryConsolidator(db);

    await consolidator.consolidate(0.85);

    expect(db.incrementBeliefContradiction).toHaveBeenCalledTimes(1);
    expect(db.incrementBeliefContradiction).toHaveBeenCalledWith(42, expect.closeTo(0.7, 5), 'thought_contra_1');
  });
});
