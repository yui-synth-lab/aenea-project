jest.mock('../../yui-protocol/dist/kernel/ai-executor-impl.js', () => ({
  createAIExecutor: jest.fn()
}));
jest.mock('../../yui-protocol/dist/kernel/ai-executor.js', () => ({
  AIExecutor: jest.fn()
}));

import express from 'express';
import http from 'node:http';
import { createDialogueRoutes } from '../../src/server/routes/dialogue';
import type { DialogueHandler, DialogueResponse } from '../../src/server/dialogue-handler';

async function postDialogue(
  app: express.Express,
  body: Record<string, unknown>
): Promise<{ status: number; json: any }> {
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind test server');
  }

  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/dialogue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    return { status: res.status, json };
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

describe('POST /api/dialogue route fallback propagation', () => {
  test('propagates isFallback and fallbackReason when handler returns fallback response', async () => {
    const fallbackResult: DialogueResponse = {
      immediate: '（少し考え込んでいる）',
      main: 'その問いについて、今はまだ明確な言葉を紡ぐことができません。',
      newQuestion: null,
      emotionalState: '熟考中',
      isFallback: true,
      fallbackReason: 'AI executor not available'
    };

    const mockHandler = {
      db: { getCurrentSystemClock: jest.fn().mockReturnValue(42) },
      handleDialogue: jest.fn().mockResolvedValue(fallbackResult)
    } as unknown as DialogueHandler;

    const app = express();
    app.use(express.json());
    app.use('/api/dialogue', createDialogueRoutes(mockHandler));

    const { status, json } = await postDialogue(app, { message: 'こんにちは' });

    expect(status).toBe(200);
    expect(json.success).toBe(false);
    expect(json.isFallback).toBe(true);
    expect(json.fallbackReason).toBe('AI executor not available');
    expect(json.dialogue.isFallback).toBe(true);
    expect(json.dialogue.fallbackReason).toBe('AI executor not available');
    expect(json.dialogue.systemClock).toBe(42);
  });

  test('returns success: true and isFallback: false for normal AI response', async () => {
    const normalResult: DialogueResponse = {
      immediate: 'なるほど。',
      main: 'それは興味深い視点ですね。',
      newQuestion: 'なぜそう感じたのでしょう？',
      emotionalState: '好奇心'
    };

    const mockHandler = {
      db: { getCurrentSystemClock: jest.fn().mockReturnValue(43) },
      handleDialogue: jest.fn().mockResolvedValue(normalResult)
    } as unknown as DialogueHandler;

    const app = express();
    app.use(express.json());
    app.use('/api/dialogue', createDialogueRoutes(mockHandler));

    const { status, json } = await postDialogue(app, { message: '問いかけ' });

    expect(status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.isFallback).toBe(false);
    expect(json.fallbackReason).toBeUndefined();
    expect(json.dialogue.isFallback).toBe(false);
    expect(json.dialogue.response).toBe('それは興味深い視点ですね。');
  });
});
