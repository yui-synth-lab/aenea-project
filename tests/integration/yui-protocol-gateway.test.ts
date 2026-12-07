jest.mock('../../yui-protocol/dist/kernel/ai-executor-impl.js', () => ({
  createAIExecutor: jest.fn()
}));
jest.mock('../../yui-protocol/dist/kernel/ai-executor.js', () => ({
  AIExecutor: jest.fn()
}));

import { withProviderValidationAndProvenance } from '../../src/integration/yui-protocol-gateway';

describe('yui-protocol-gateway provider validation and provenance', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  test('accepts llamacpp and llamacpp-local and forwards trimmed provider to factory', () => {
    const innerFactory = jest.fn((_agentId: string, opts?: any) => ({
      provider: opts?.provider,
      execute: jest.fn().mockResolvedValue({ success: true, content: 'real output' })
    }));
    const wrapped = withProviderValidationAndProvenance(innerFactory);

    const exec1 = wrapped('somnia', { provider: 'llamacpp', model: 'gemma' });
    expect(exec1.provider).toBe('llamacpp');
    expect((exec1 as any).isMock).toBeUndefined();

    const exec2 = wrapped('somnia', { provider: 'llamacpp-local', model: 'gemma' });
    expect(exec2.provider).toBe('llamacpp-local');

    const exec3 = wrapped('theoria', { provider: 'ollama ', model: 'llama3' });
    expect(exec3.provider).toBe('ollama');
    expect(innerFactory).toHaveBeenLastCalledWith('theoria', { provider: 'ollama', model: 'llama3' });
  });

  test('rejects unknown explicit provider and unknown DEFAULT_LLM_PROVIDER', () => {
    const innerFactory = jest.fn();
    const wrapped = withProviderValidationAndProvenance(innerFactory);

    expect(() => wrapped('theoria', { provider: 'llama-cpp' })).toThrow(/Unsupported AI provider/);
    expect(() => wrapped('theoria', { provider: 'invalid-provider-fixture' })).toThrow(/Unsupported AI provider/);

    process.env.DEFAULT_LLM_PROVIDER = 'unknown-default-provider';
    expect(() => wrapped('theoria', {})).toThrow(/Unsupported AI provider/);
    expect(innerFactory).not.toHaveBeenCalled();
  });

  test('marks mock provider and Mock* executors with structured isMock provenance', async () => {
    class MockExecutor {
      async execute() {
        return { success: true, content: 'Mock response' };
      }
    }
    const wrapped = withProviderValidationAndProvenance((_agentId: string, _opts?: any) => new MockExecutor());
    const exec = wrapped('dialogue-llm', { provider: 'mock' });

    expect((exec as any).isMock).toBe(true);
    const res = await exec.execute();
    expect((res as any).isMock).toBe(true);
  });
});
