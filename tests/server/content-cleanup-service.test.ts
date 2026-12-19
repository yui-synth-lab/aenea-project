import { ContentCleanupService, stripCleanupHeader } from '../../src/server/content-cleanup-service.js';

describe('stripCleanupHeader', () => {
  it.each([
    ['クリーンアップされた要約：意識は変化する。', '意識は変化する。'],
    ['クリーンアップされた要約: 意識は変化する。', '意識は変化する。'],
    ['クリーンアップされた要約（150字以内）：意識は変化する。', '意識は変化する。'],
    ['クリーンアップされた要約（149文字）：意識は変化する。', '意識は変化する。'],
    ['クリーンアップされた要約 (150文字以内): 意識は変化する。', '意識は変化する。'],
    ['**クリーンアップされた要約（150字以内）：** 意識は変化する。', '意識は変化する。'],
    ['- クリーンアップされた要約（150字以内）：意識は変化する。', '意識は変化する。'],
    ['クリーンアップされた要約（150字以内）：\n意識は変化する。', '意識は変化する。'],
    ['この思考の要約は重要であり、クリーンアップされた要約ではない。', 'この思考の要約は重要であり、クリーンアップされた要約ではない。'],
    ['通常の哲学的思考テキスト。', '通常の哲学的思考テキスト。'],
  ])('handles thought summary variation %#', (input, expected) => {
    expect(stripCleanupHeader(input, '要約')).toBe(expected);
  });

  it.each([
    ['クリーンアップされた信念：対立が成長を生む。', '対立が成長を生む。'],
    ['クリーンアップされた信念（300字以内）：対立が成長を生む。', '対立が成長を生む。'],
    ['クリーンアップされた信念 (200文字): 対立が成長を生む。', '対立が成長を生む。'],
    ['対立が成長を生むという信念は重要だ。', '対立が成長を生むという信念は重要だ。'],
  ])('handles belief variation %#', (input, expected) => {
    expect(stripCleanupHeader(input, '信念')).toBe(expected);
  });

  it('strips header in ContentCleanupService.cleanThought before returning', async () => {
    const fakeExecutor = {
      execute: async () => ({
        success: true,
        content: 'クリーンアップされた要約（150字以内）：自我は他者との対話の中で再構成され続ける。',
      }),
    };
    const service = new ContentCleanupService(fakeExecutor);
    const input = 'あ'.repeat(120);
    await expect(service.cleanThought(input)).resolves.toBe(
      '自我は他者との対話の中で再構成され続ける。'
    );
  });

  it('leaves normal prose untouched in ContentCleanupService.cleanThought', async () => {
    const fakeExecutor = {
      execute: async () => ({
        success: true,
        content: '自我は他者との対話の中で再構成され続ける。',
      }),
    };
    const service = new ContentCleanupService(fakeExecutor);
    const input = 'あ'.repeat(120);
    await expect(service.cleanThought(input)).resolves.toBe(
      '自我は他者との対話の中で再構成され続ける。'
    );
  });
});
