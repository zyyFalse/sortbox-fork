import { useState, type ReactElement } from 'react';
import type { PlanReviewViewModel } from '@shared/viewmodel/PlanReviewViewModel';
import { CheckIcon, FileTypeIcon, SparklesIcon } from '../components/Icons';
import { formatBytes } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function PlanReviewView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<PlanReviewViewModel>('PlanReviewViewModel');
  const state = useViewModel(vm);
  const [mergeFrom, setMergeFrom] = useState('');
  const [mergeTo, setMergeTo] = useState('');
  const [customFolderMap, setCustomFolderMap] = useState<Record<number, string>>({});

  const plan = state.plan;
  const items = vm.filteredItems();
  const newFolders = vm.newFolders();

  if (!plan) {
    return (
      <section className="page">
        <header className="page-header">
          <div>
            <h1 className="page-title">分拣方案审核</h1>
            <p className="page-subtitle">执行前逐条审核 AI 的归宿、新建目录与智能重命名建议</p>
          </div>
        </header>
        <div className="surface">
          <div className="empty-state">
            <h3>当前没有待审核的分拣方案</h3>
            <p>点击下方按钮，让 AI 读取待整理目录中的文件特征与少量正文摘要，生成一份可微调的分拣计划。</p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={state.loading}
              onClick={() => void vm.regenerate()}
            >
              <SparklesIcon size={15} /> {state.loading ? '正在分析…' : '立即扫描并生成方案'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">分拣方案审核</h1>
          <p className="page-subtitle">
            共 {plan.totalCount} 个文件 · 勾选 {plan.moveCount} 项归档 · 新建目录 {plan.newFolderCount} 个 · 重命名 {plan.renameCount} 项
            {plan.instruction ? ` · 指令：「${plan.instruction}」` : ''}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={() => void vm.setAllChecked(true)}>全选归档</button>
          <button type="button" className="btn btn-sm" onClick={() => void vm.setAllChecked(false)}>取消全选</button>
          <button type="button" className="btn btn-sm" onClick={() => void vm.setAllRename(false)}>关闭全部重命名</button>
          <button type="button" className="btn btn-sm" disabled={state.loading} onClick={() => void vm.regenerate(plan.instruction)}>
            重新分析
          </button>
        </div>
      </header>

      <div className="row-between">
        <div className="filter-tabs" role="tablist">
          {([
            ['all', `全部 (${plan.totalCount})`],
            ['move', '计划归档'],
            ['new_folder', `新建目录 (${newFolders.length})`],
            ['rename', '含重命名'],
            ['stay', '暂留原地']
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`filter-tab ${state.filter === key ? 'active' : ''}`}
              onClick={() => vm.setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-soft btn-sm"
          disabled={state.learning}
          onClick={() => void vm.learnFromCurrentPlan()}
        >
          <SparklesIcon size={14} /> {state.learning ? '正在提炼习惯…' : '仅根据本次微调更新习惯'}
        </button>
      </div>

      {newFolders.length >= 2 ? (
        <div className="merge-bar">
          <span>
            本次方案将新建 <strong>{newFolders.length}</strong> 个文件夹：
            {newFolders.map((f) => `「${f.label}」(${f.count})`).join('、')}
          </span>
          <div className="row" style={{ gap: 6 }}>
            <select
              className="select"
              style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
              value={mergeFrom}
              onChange={(e) => setMergeFrom(e.target.value)}
            >
              <option value="">选择待合并的新目录…</option>
              {newFolders.map((f) => (
                <option key={f.label} value={f.label}>{f.label}</option>
              ))}
            </select>
            <span>→</span>
            <input
              className="input"
              style={{ width: 150, padding: '4px 8px', fontSize: 12 }}
              placeholder="合并到目标目录名"
              list="plan-existing-folders"
              value={mergeTo}
              onChange={(e) => setMergeTo(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={!mergeFrom || !mergeTo.trim()}
              onClick={() => {
                void vm.mergeNewFolder(mergeFrom, mergeTo.trim());
                setMergeFrom('');
                setMergeTo('');
              }}
            >
              一键合并
            </button>
          </div>
        </div>
      ) : null}

      <datalist id="plan-existing-folders">
        {plan.existingFolders.map((name) => (
          <option key={name} value={name} />
        ))}
        {newFolders.map((f) => (
          <option key={`new-${f.label}`} value={f.label} />
        ))}
      </datalist>

      <div className="surface-flush">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 38 }}>选</th>
                <th>文件与 AI 内容摘要</th>
                <th style={{ width: 230 }}>归宿目录</th>
                <th>分类依据</th>
                <th style={{ width: 88 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const draftFolder = customFolderMap[item.id] ?? item.targetFolder;
                return (
                  <tr key={item.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={item.checked && item.action === 'move'}
                        disabled={item.action === 'stay'}
                        onChange={(e) => void vm.patchItem(item.id, { checked: e.target.checked })}
                        aria-label={`选择 ${item.fileName}`}
                      />
                    </td>
                    <td>
                      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                        <FileTypeIcon extension={item.extension} className="file-icon" size={16} />
                        <strong>{item.fileName}</strong>
                        <span className="num" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {formatBytes(item.sizeBytes)}
                        </span>
                        {item.userEdited ? <span className="badge badge-info">已微调</span> : null}
                      </div>
                      <div className="file-sub">{item.aiSummary}</div>
                      {item.tags.length > 0 ? (
                        <div className="row" style={{ gap: 4, marginTop: 4 }}>
                          {item.tags.map((tag) => (
                            <span key={tag} className="badge badge-neutral" style={{ fontSize: 11 }}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {item.suggestedName ? (
                        <div className="diff-pill">
                          <label className="row" style={{ gap: 5, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={item.applyRename}
                              onChange={(e) => void vm.patchItem(item.id, { applyRename: e.target.checked })}
                            />
                            <span>重命名 →</span>
                            <strong className="mono">{item.suggestedName}</strong>
                          </label>
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {item.action === 'stay' ? (
                        <span className="badge badge-neutral">暂留在原目录</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <input
                              className="input"
                              style={{ padding: '5px 8px', fontSize: 12.5 }}
                              list="plan-existing-folders"
                              value={draftFolder}
                              onChange={(e) =>
                                setCustomFolderMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              onBlur={() => {
                                const trimmed = draftFolder.trim();
                                if (trimmed && trimmed !== item.targetFolder) {
                                  void vm.patchItem(item.id, { action: 'move', targetFolder: trimmed, checked: true });
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const trimmed = draftFolder.trim();
                                  if (trimmed && trimmed !== item.targetFolder) {
                                    void vm.patchItem(item.id, { action: 'move', targetFolder: trimmed, checked: true });
                                  }
                                }
                              }}
                            />
                          </div>
                          <div>
                            {item.isNewFolder ? (
                              <span className="badge badge-warning">新建目录</span>
                            ) : (
                              <span className="badge badge-success">复用已有目录</span>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td style={{ color: 'var(--ink-secondary)', maxWidth: 260 }}>
                      <div>{item.reason}</div>
                      <div className="num" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                        置信度 {Math.round(item.confidence * 100)}%
                      </div>
                    </td>
                    <td>
                      {item.action === 'move' ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void vm.patchItem(item.id, { action: 'stay', checked: false })}
                        >
                          留原地
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            void vm.patchItem(item.id, {
                              action: 'move',
                              targetFolder: item.targetFolder || '文档',
                              checked: true
                            })
                          }
                        >
                          设为归档
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="plan-footer">
        <div className="row" style={{ gap: 18 }}>
          <label className="row" style={{ gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={state.dryRun} onChange={(e) => vm.setDryRun(e.target.checked)} />
            <span>试运行（只记录结果，不移动磁盘文件）</span>
          </label>
          <label className="row" style={{ gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={state.learnAfterExecute}
              disabled={state.dryRun}
              onChange={(e) => vm.setLearnAfterExecute(e.target.checked)}
            />
            <span>执行后自动总结本次微调习惯</span>
          </label>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={state.executing || plan.moveCount === 0}
          onClick={() => void vm.execute()}
        >
          <CheckIcon size={15} />
          {state.executing
            ? '正在执行…'
            : state.dryRun
              ? `执行试运行 (${plan.moveCount})`
              : `确认并安全归档 (${plan.moveCount} 个文件)`}
        </button>
      </div>
    </section>
  );
}
