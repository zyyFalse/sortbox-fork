import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractJsonPayload, OpenAICompatibleAgent, type ActiveModelEndpoint } from '../../src/main/agent/filingAgent';

const qwenEndpoint: ActiveModelEndpoint = {
  provider: 'qwen',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  modelId: 'qwen-plus',
  secret: 'dummy-qwen-key-for-unit-test',
  requiresKey: true
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OpenAICompatibleAgent (Qwen / universal compatible)', () => {
  it('extracts JSON cleanly even with <think> blocks and markdown fences', () => {
    const raw = '<think>分析中...</think>\n```json\n{"items":[{"fileName":"a.pdf","action":"move","targetFolder":"数据挖掘"}]}\n```';
    const parsed = extractJsonPayload(raw) as { items: Array<{ targetFolder: string }> };
    expect(parsed.items[0]?.targetFolder).toBe('数据挖掘');
  });

  it('plans a batch via Qwen-compatible endpoint and applies smart rename only when appropriate', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'qwen-plus',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [
                    {
                      fileName: '12345.pdf',
                      action: 'move',
                      targetFolder: '数据挖掘',
                      suggestedName: '数据挖掘_决策树讲义.pdf',
                      summary: '数据挖掘第三章决策树算法课件',
                      tags: ['数据挖掘', '课件'],
                      reason: '内容属于数据挖掘课程',
                      confidence: 0.94
                    },
                    {
                      fileName: '全栈开发报告.docx',
                      action: 'move',
                      targetFolder: '课程作业',
                      suggestedName: '不应该改名.docx',
                      summary: '全栈开发技术期末项目报告',
                      tags: ['全栈开发'],
                      reason: '课程作业文档',
                      confidence: 0.91
                    }
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const agent = new OpenAICompatibleAgent();
    const proposals = await agent.planBatch(qwenEndpoint, {
      files: [
        {
          filePath: 'C:/dl/12345.pdf',
          fileName: '12345.pdf',
          sizeBytes: 1024,
          modifiedAt: 1000,
          evidence: { fileName: '12345.pdf', extension: 'pdf', repairedName: '12345.pdf', title: null, excerpt: '决策树 ID3 C4.5', archiveNames: [] }
        },
        {
          filePath: 'C:/dl/全栈开发报告.docx',
          fileName: '全栈开发报告.docx',
          sizeBytes: 2048,
          modifiedAt: 1000,
          evidence: { fileName: '全栈开发报告.docx', extension: 'docx', repairedName: '全栈开发报告.docx', title: null, excerpt: '全栈开发 MVVM', archiveNames: [] }
        }
      ],
      existingFolders: [{ id: 1, label: '数据挖掘', directory: 'D:/archive/数据挖掘', createdAt: 1, fileCount: 3, sampleFiles: ['ch1.pdf'] }],
      habits: [],
      renameMode: 'meaningless_only',
      filingHint: '',
      instruction: ''
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(proposals[0]?.isNewFolder).toBe(false);
    expect(proposals[0]?.suggestedName).toBe('数据挖掘_决策树讲义.pdf');
    expect(proposals[0]?.applyRename).toBe(true);
    // 原文件名已清晰可读，meaningless_only 模式下屏蔽重命名建议
    expect(proposals[1]?.isNewFolder).toBe(true);
    expect(proposals[1]?.suggestedName).toBeNull();
  });

  it('tests connection and translates HTTP 401 cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));
    const agent = new OpenAICompatibleAgent();
    const res = await agent.testConnection(qwenEndpoint);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('鉴权失败');
  });
});
