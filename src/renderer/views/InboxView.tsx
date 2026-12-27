import type { ReactElement } from 'react';
import type { InboxViewModel } from '@shared/viewmodel/InboxViewModel';
import { ExternalIcon, FileTypeIcon, SearchIcon, SparklesIcon } from '../components/Icons';
import { formatBytes, formatTime } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function InboxView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<InboxViewModel>('InboxViewModel');
  const state = useViewModel(vm);
  const files = vm.filteredFiles();

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">待整理目录</h1>
          <p className="page-subtitle mono">{state.watchDir || '尚未选择待整理目录'}</p>
        </div>
        <div className="header-actions">
          {state.watchDir ? (
            <button type="button" className="btn btn-sm" onClick={() => void vm.reveal(state.watchDir)}>
              <ExternalIcon size={14} /> 打开目录
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={state.analyzing || state.files.length === 0}
            onClick={() => void vm.analyzeNow()}
          >
            <SparklesIcon size={14} /> {state.analyzing ? '正在分析…' : 'AI 分析这些文件'}
          </button>
        </div>
      </header>

      <div className="row-between">
        <div style={{ position: 'relative', width: 280 }}>
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="按文件名或扩展名筛选…"
            value={state.keyword}
            onChange={(e) => vm.setKeyword(e.target.value)}
          />
          <span style={{ position: 'absolute', left: 10, top: 9, color: 'var(--ink-muted)' }}>
            <SearchIcon size={15} />
          </span>
        </div>
        <span className="num" style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
          当前目录共 {state.files.length} 个文件（仅扫描顶层普通文件）
        </span>
      </div>

      <div className="surface-flush">
        {files.length === 0 ? (
          <div className="empty-state">
            <h3>{state.watchDir ? '当前目录非常整洁' : '尚未选择待整理目录'}</h3>
            <p>
              {state.watchDir
                ? '没有匹配的文件等待整理。放入新文件后点击「AI 分析这些文件」即可生成分拣方案。'
                : '请先在工作台选择你要整理的目录（如系统下载目录或桌面）。'}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>类型</th>
                  <th>大小</th>
                  <th>修改时间</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <tr key={file.path}>
                    <td>
                      <button type="button" className="file-link" onClick={() => vm.openFile(file)}>
                        <FileTypeIcon extension={file.extension} className="file-icon" size={16} />
                        <span>{file.fileName}</span>
                      </button>
                      {file.aiSummary ? <div className="file-sub">{file.aiSummary}</div> : null}
                    </td>
                    <td>
                      <span className="badge badge-neutral mono">{file.extension || '无'}</span>
                    </td>
                    <td className="num">{formatBytes(file.sizeBytes)}</td>
                    <td className="num" style={{ color: 'var(--ink-secondary)' }}>
                      {formatTime(file.modifiedAt)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        title="在资源管理器中定位"
                        onClick={() => void vm.reveal(file.path)}
                      >
                        <ExternalIcon size={14} /> 定位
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
