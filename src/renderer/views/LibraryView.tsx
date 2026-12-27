import type { ReactElement } from 'react';
import type { LibraryViewModel } from '@shared/viewmodel/LibraryViewModel';
import { ExternalIcon, FileTypeIcon, SearchIcon } from '../components/Icons';
import { formatBytes } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function LibraryView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<LibraryViewModel>('LibraryViewModel');
  const state = useViewModel(vm);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">资料库</h1>
          <p className="page-subtitle">支持按文件名、AI 内容摘要、标签、状态与归档目录即时检索</p>
        </div>
        <span className="num" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
          共匹配 {state.materials.length} 条档案
        </span>
      </header>

      <div className="row-between">
        <div className="row" style={{ flex: 1 }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="搜文件名、摘要关键词或标签…"
              value={state.query.keyword}
              onChange={(e) => void vm.setKeyword(e.target.value)}
            />
            <span style={{ position: 'absolute', left: 10, top: 9, color: 'var(--ink-muted)' }}>
              <SearchIcon size={15} />
            </span>
          </div>

          <div className="filter-tabs" role="tablist">
            {([
              ['all', '全部'],
              ['filed', '已归档'],
              ['pending', '待整理']
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`filter-tab ${state.query.status === key ? 'active' : ''}`}
                onClick={() => void vm.setStatus(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            className="select"
            style={{ width: 'auto', minWidth: 140 }}
            aria-label="按目录筛选"
            value={state.query.folderLabel}
            onChange={(e) => void vm.setFolderLabel(e.target.value)}
          >
            <option value="">全部文件夹</option>
            {state.folders.map((f) => (
              <option key={f.directory} value={f.label}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="surface-flush">
        {state.materials.length === 0 ? (
          <div className="empty-state">
            <h3>没有匹配的资料记录</h3>
            <p>经过 AI 分析并归档的文件会自动沉淀摘要与标签到这里，方便以后快速按内容找回。</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>文件与内容摘要</th>
                  <th>归档目录</th>
                  <th>状态</th>
                  <th>大小</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {state.materials.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button type="button" className="file-link" onClick={() => vm.openMaterial(item.id)}>
                        <FileTypeIcon extension={item.extension} className="file-icon" size={16} />
                        <span>{item.fileName}</span>
                      </button>
                      {item.aiSummary ? <div className="file-sub">{item.aiSummary}</div> : null}
                      {item.tags.length > 0 ? (
                        <div className="row" style={{ gap: 4, marginTop: 4 }}>
                          {item.tags.map((tag) => (
                            <span key={tag} className="badge badge-neutral" style={{ fontSize: 11 }}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {item.folderLabel ? (
                        <span className="badge badge-accent">{item.folderLabel}</span>
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      {item.status === 'filed' ? (
                        <span className="badge badge-success">已归档</span>
                      ) : (
                        <span className="badge badge-neutral">原目录</span>
                      )}
                    </td>
                    <td className="num">{formatBytes(item.sizeBytes)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void vm.reveal(item.currentPath)}
                      >
                        <ExternalIcon size={14} /> 定位
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => vm.openMaterial(item.id)}
                      >
                        详情
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
