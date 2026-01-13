import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { embed, embedMany } from 'ai';
import {
  getEmbeddingApiKey,
  hasEmbeddingApiKey,
  embedText,
  embedTexts,
  toFloat32Array,
  getEmbeddingDimensions,
  getEmbeddingModelName,
} from './embeddings.js';

vi.mock('ai', () => ({
  embed: vi.fn(),
  embedMany: vi.fn(),
}));

vi.mock('@ai-sdk/openai', () => ({
  openai: {
    embedding: vi.fn(() => ({ modelId: 'text-embedding-3-small', dimensions: 512 })),
  },
}));

describe('getEmbeddingApiKey', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should return API key when set', () => {
    process.env.OPENAI_API_KEY = 'test-api-key';
    expect(getEmbeddingApiKey()).toBe('test-api-key');
  });

  it('should throw when API key not set', () => {
    delete process.env.OPENAI_API_KEY;
    expect(() => getEmbeddingApiKey()).toThrow('OPENAI_API_KEY');
  });
});

describe('hasEmbeddingApiKey', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should return true when API key is set', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    expect(hasEmbeddingApiKey()).toBe(true);
  });

  it('should return false when API key is not set', () => {
    delete process.env.OPENAI_API_KEY;
    expect(hasEmbeddingApiKey()).toBe(false);
  });

  it('should return false for empty string', () => {
    process.env.OPENAI_API_KEY = '';
    expect(hasEmbeddingApiKey()).toBe(false);
  });
});

describe('embedText', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return embedding and token count', async () => {
    const mockEmbedding = new Array(512).fill(0.1);
    vi.mocked(embed).mockResolvedValue({
      embedding: mockEmbedding,
      usage: { tokens: 10 },
    } as never);

    const result = await embedText('Test text');

    expect(embed).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 'Test text',
      })
    );
    expect(result.embedding).toEqual(mockEmbedding);
    expect(result.tokenCount).toBe(10);
  });

  it('should handle missing usage data', async () => {
    vi.mocked(embed).mockResolvedValue({
      embedding: new Array(512).fill(0),
      usage: undefined,
    } as never);

    const result = await embedText('Test');

    expect(result.tokenCount).toBe(0);
  });
});

describe('embedTexts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return empty result for empty input', async () => {
    const result = await embedTexts([]);

    expect(result.embeddings).toEqual([]);
    expect(result.totalTokens).toBe(0);
    expect(embedMany).not.toHaveBeenCalled();
  });

  it('should return embeddings for multiple texts', async () => {
    const mockEmbeddings = [
      new Array(512).fill(0.1),
      new Array(512).fill(0.2),
    ];
    vi.mocked(embedMany).mockResolvedValue({
      embeddings: mockEmbeddings,
      usage: { tokens: 20 },
    } as never);

    const result = await embedTexts(['text1', 'text2']);

    expect(embedMany).toHaveBeenCalledWith(
      expect.objectContaining({
        values: ['text1', 'text2'],
      })
    );
    expect(result.embeddings).toHaveLength(2);
    expect(result.totalTokens).toBe(20);
  });

  it('should batch large inputs', async () => {
    // Create array larger than MAX_BATCH_SIZE (2048)
    const texts = new Array(3000).fill('test');
    const mockEmbedding = new Array(512).fill(0.1);

    vi.mocked(embedMany).mockResolvedValue({
      embeddings: new Array(2048).fill(mockEmbedding),
      usage: { tokens: 2048 },
    } as never);

    await embedTexts(texts);

    // Should be called twice: once for first 2048, once for remaining 952
    expect(embedMany).toHaveBeenCalledTimes(2);
  });

  it('should aggregate tokens across batches', async () => {
    const texts = new Array(3000).fill('test');
    const mockEmbedding = new Array(512).fill(0.1);

    vi.mocked(embedMany)
      .mockResolvedValueOnce({
        embeddings: new Array(2048).fill(mockEmbedding),
        usage: { tokens: 2048 },
      } as never)
      .mockResolvedValueOnce({
        embeddings: new Array(952).fill(mockEmbedding),
        usage: { tokens: 952 },
      } as never);

    const result = await embedTexts(texts);

    expect(result.totalTokens).toBe(3000);
    expect(result.embeddings).toHaveLength(3000);
  });

  it('should handle missing usage in batch', async () => {
    vi.mocked(embedMany).mockResolvedValue({
      embeddings: [new Array(512).fill(0.1)],
      usage: undefined,
    } as never);

    const result = await embedTexts(['test']);

    expect(result.totalTokens).toBe(0);
  });
});

describe('toFloat32Array', () => {
  it('should convert number array to Float32Array', () => {
    const input = [0.1, 0.2, 0.3];
    const result = toFloat32Array(input);

    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(3);
    expect(result[0]).toBeCloseTo(0.1, 5);
    expect(result[1]).toBeCloseTo(0.2, 5);
    expect(result[2]).toBeCloseTo(0.3, 5);
  });

  it('should handle empty array', () => {
    const result = toFloat32Array([]);
    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(0);
  });
});

describe('getEmbeddingDimensions', () => {
  it('should return 512', () => {
    expect(getEmbeddingDimensions()).toBe(512);
  });
});

describe('getEmbeddingModelName', () => {
  it('should return model name with dimensions', () => {
    expect(getEmbeddingModelName()).toBe('text-embedding-3-small:512d');
  });
});
