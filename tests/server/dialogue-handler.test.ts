import { DialogueHandler } from '../../src/server/dialogue-handler';
import { DatabaseManager } from '../../src/server/database-manager';
import { AIExecutor } from '../../src/server/ai-executor';
import ConsciousnessBackend from '../../src/server/consciousness-backend';
import { analyzeDialogueSentiment } from '../../src/aenea/somnia/core/dialogue-sentiment';

// Mock dependencies
jest.mock('../../yui-protocol/dist/kernel/ai-executor-impl.js', () => ({
  createAIExecutor: jest.fn()
}));
jest.mock('../../yui-protocol/dist/kernel/ai-executor.js', () => ({
  AIExecutor: jest.fn()
}));
jest.mock('../../src/server/database-manager');
jest.mock('../../src/server/ai-executor');
jest.mock('../../src/server/consciousness-backend');
jest.mock('../../src/aenea/somnia/core/dialogue-sentiment');
jest.mock('../../src/rag/index', () => ({
  isRAGEnabled: jest.fn().mockReturnValue(false),
  searchRAG: jest.fn(),
  ingestDialogueToRAG: jest.fn().mockResolvedValue({})
}));
jest.mock('../../src/platform/logger', () => ({
  log: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  }
}));

describe('DialogueHandler Attitude Change Integration', () => {
  let dialogueHandler: DialogueHandler;
  let mockDb: jest.Mocked<DatabaseManager>;
  let mockAi: jest.Mocked<AIExecutor>;
  let mockBackend: jest.Mocked<ConsciousnessBackend>;

  beforeEach(() => {
    mockDb = new DatabaseManager() as jest.Mocked<DatabaseManager>;
    mockAi = {
      execute: jest.fn().mockResolvedValue({
        success: true,
        content: '即座の反応: テスト\n応答本文: テスト本文\n新しい問い: なぜ？\n感情状態: 良好'
      })
    } as any;
    mockBackend = new ConsciousnessBackend() as jest.Mocked<ConsciousnessBackend>;
    mockBackend.getSomniaState.mockReturnValue({
      mode: 'awake',
      somatic: { lambda: 0, phi: 100, mu: { serotonin: 0.5, dopamine: 0.5, cortisol: 0.5, oxytocin: 0.5 } },
      affective: { theta: 0.5, psi: 0.5, xi: 0 },
      cognitive: { qualia: '平穏' }
    } as any);

    // Setup DB mocks
    mockDb.getConsciousnessState.mockReturnValue({
      systemClock: 1,
      energy: 100,
      totalQuestions: 0,
      totalThoughts: 0,
      lastActivity: new Date().toISOString()
    });
    mockDb.getCoreBeliefs.mockReturnValue([]);
    mockDb.getCurrentDPDWeights.mockReturnValue({ 
      empathy: 0.33, 
      coherence: 0.33, 
      dissonance: 0.34,
      timestamp: Date.now(),
      version: 1
    });
    mockDb.getSignificantThoughts.mockReturnValue([]);
    mockDb.getRecentDialogueMemories.mockReturnValue([]);
    mockDb.getCurrentSystemClock.mockReturnValue(1);

    dialogueHandler = new DialogueHandler(mockDb, mockAi, mockBackend);

    // Mock sentiment analysis
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0,
      significance: 0
    });
  });

  test('should call applyDialogueSentiment when sentiment is not neutral', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'joyful',
      valence: 0.7,
      arousal: 0.5,
      significance: 0.4
    });

    await dialogueHandler.handleDialogue('ありがとう！');

    expect(mockBackend.applyDialogueSentiment).toHaveBeenCalledWith(expect.objectContaining({
      context: 'joyful',
      valence: 0.7,
      arousal: 0.5,
      significance: 0.4
    }));
  });

  test('should NOT call applyDialogueSentiment when sentiment is neutral', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0,
      significance: 0
    });

    await dialogueHandler.handleDialogue('今日はいい天気ですね。');

    expect(mockBackend.applyDialogueSentiment).not.toHaveBeenCalled();
  });

  test('should proceed with dialogue even if sentiment application fails', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'hostile',
      valence: -0.9,
      arousal: 0.8,
      significance: 0.5
    });
    
    // Make backend call throw
    mockBackend.applyDialogueSentiment.mockImplementation(() => {
      throw new Error('Async failure simulation');
    });

    const response = await dialogueHandler.handleDialogue('嫌いだ！');

    expect(response).toBeDefined();
    expect(response.main).toBe('テスト本文');
  });

  test('should flag fallback response explicitly when AI execution fails', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute.mockResolvedValueOnce({
      success: false,
      content: '',
      duration: 10,
      error: 'Upstream timeout'
    });

    const response = await dialogueHandler.handleDialogue('問いの行方は？');

    expect(response.isFallback).toBe(true);
    expect(response.fallbackReason).toBe('Upstream timeout');
    expect(mockDb.saveDialogue).not.toHaveBeenCalled();
  });

  test('should flag empty AI response as fallback and skip DB persistence', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute.mockResolvedValueOnce({
      success: true,
      content: '   ',
      duration: 12
    });

    const response = await dialogueHandler.handleDialogue('空応答テスト');

    expect(response.isFallback).toBe(true);
    expect(response.fallbackReason).toBe('Empty AI response');
    expect(mockDb.saveDialogue).not.toHaveBeenCalled();
  });

  test('should flag structured response missing body as fallback and skip DB persistence', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute.mockResolvedValueOnce({
      success: true,
      content: '即座の反応: なるほど。\n感情状態: 静穏',
      duration: 15
    });

    const response = await dialogueHandler.handleDialogue('構造化本文欠落テスト');

    expect(response.isFallback).toBe(true);
    expect(response.fallbackReason).toBe('Missing response body in structured output');
    expect(mockDb.saveDialogue).not.toHaveBeenCalled();
  });

  test('should NOT persist failed LLM output as dialogue memory when summarization fails', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute
      .mockResolvedValueOnce({
        success: true,
        content: '即座の反応: いいですね\n応答本文: しっかりとした応答本文です。\n感情状態: 穏やか',
        duration: 20
      })
      .mockResolvedValueOnce({
        success: false,
        content: 'ERROR_RATE_LIMIT_EXCEEDED',
        error: 'Rate limit exceeded',
        duration: 5
      });

    const response = await dialogueHandler.handleDialogue('要約失敗テスト');
    // Allow async summarizeAndSaveMemory microtask to settle
    await new Promise(resolve => setImmediate(resolve));

    expect(response.isFallback).toBeUndefined();
    expect(mockDb.saveDialogue).toHaveBeenCalledTimes(1);
    expect(mockDb.saveDialogueMemory).not.toHaveBeenCalled();
  });

  test.each([
    ['label only', '応答本文:'],
    ['empty body before next label', '応答本文:\n感情状態: 静穏\n'],
    ['quoted whitespace body', '応答本文: 「   」\n感情状態: 静穏'],
    ['bold markdown labels missing body', '**即座の反応:** なるほど\n**感情状態:** 静穏'],
    ['mixed plain and bold labels with empty body', '応答本文:\n**感情状態:** 静穏'],
    ['combined emphasis missing body', '***即座の反応:*** なるほど\n***感情状態:*** 静穏'],
    ['numbered list missing body', '1. 即座の反応: なるほど\n2. 感情状態: 静穏'],
    ['space before colon missing body', '即座の反応 : なるほど\n感情状態 : 静穏'],
    ['mixed plain and combined emphasis', '応答本文:\n***感情状態:*** 静穏']
  ])('should reject structured output with empty body (%s) as fallback', async (_label, content) => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute.mockResolvedValueOnce({
      success: true,
      content,
      duration: 10
    });

    const response = await dialogueHandler.handleDialogue('構造化テスト');
    expect(response.isFallback).toBe(true);
    expect(mockDb.saveDialogue).not.toHaveBeenCalled();
  });

  test.each([
    '**即座の反応:** なるほど\n**応答本文:** 正常な太字構造化返答です。\n**感情状態:** 静穏',
    '1. ***即座の反応*** : なるほど\n2. ***応答本文*** : 正常な太字構造化返答です。\n3. ***感情状態*** : 静穏'
  ])('should parse decorated structured response with valid body normally', async (content) => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute
      .mockResolvedValueOnce({
        success: true,
        content,
        duration: 10
      })
      .mockResolvedValueOnce({
        success: true,
        content: '要約テスト',
        duration: 5
      });

    const response = await dialogueHandler.handleDialogue('太字正常テスト');
    expect(response.isFallback).toBeUndefined();
    expect(response.immediate).toBe('なるほど');
    expect(response.main).toBe('正常な太字構造化返答です。');
    expect(response.emotionalState).toBe('静穏');
    expect(mockDb.saveDialogue).toHaveBeenCalledTimes(1);
  });

  test('should accept valid structured response ending at EOF and plain text responses', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute
      .mockResolvedValueOnce({
        success: true,
        content: '即座の反応: なるほど\n応答本文: 正常な返事。',
        duration: 10
      })
      .mockResolvedValueOnce({
        success: true,
        content: '要約テスト',
        duration: 5
      });

    const structured = await dialogueHandler.handleDialogue('末尾本文テスト');
    expect(structured.isFallback).toBeUndefined();
    expect(structured.immediate).toBe('なるほど');
    expect(structured.main).toBe('正常な返事。');

    mockAi.execute
      .mockResolvedValueOnce({
        success: true,
        content: '純粋なプレーンテキストの返答です。',
        duration: 10
      })
      .mockResolvedValueOnce({
        success: true,
        content: '要約テスト2',
        duration: 5
      });

    const plain = await dialogueHandler.handleDialogue('プレーンテスト');
    expect(plain.isFallback).toBeUndefined();
    expect(plain.main).toBe('純粋なプレーンテキストの返答です。');
  });

  test('should treat mock executor responses as fallback and skip DB persistence', async () => {
    (analyzeDialogueSentiment as jest.Mock).mockReturnValue({
      label: 'neutral',
      valence: 0,
      arousal: 0.2,
      significance: 0.1
    });
    mockAi.execute.mockResolvedValueOnce({
      success: true,
      content: 'Mock response for dialogue',
      duration: 1,
      isMock: true
    } as any);

    const response = await dialogueHandler.handleDialogue('モックテスト');
    expect(response.isFallback).toBe(true);
    expect(response.fallbackReason).toContain('Mock');
    expect(mockDb.saveDialogue).not.toHaveBeenCalled();
  });
});
