import type { ReactElement } from 'react';
import type { FileDetailViewModel } from '@shared/viewmodel/FileDetailViewModel';
import type { FolderDetailViewModel } from '@shared/viewmodel/FolderDetailViewModel';
import type { RoundDetailViewModel } from '@shared/viewmodel/RoundDetailViewModel';
import { ArrowLeftIcon, ExternalIcon, FileTypeIcon, UndoIcon } from '../components/Icons';
import { formatBytes, formatTime } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function FolderDetailView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<FolderDetailViewModel>('FolderDetailViewModel');
  const state = useViewModel(vm);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.goBack()}>
              <ArrowLeftIcon size={14} /> 返回归档目录
            </button>
          </div>
          <h1 className="page-title">{state.folder?.label ?? '文件夹详情'}</h1>
          <p className="page-subtitle mono">{state.folder?.directory ?? state.directory}</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void vm.reveal(state.folder?.directory ?? state.directory)}
          >
            <ExternalIcon size={14} /> 在资源管理器中打开
          </button>
        </div>
      </header>

      <div className="surface-flush">
        {state.files.length === 0 ? (
          <div className="empty-state">
            <h3>这个文件夹目前是空的</h3>
            <p>该目录下没有文件，你可以返回查看其他归档目录。</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>文件名与摘要</th>
                  <th>扩展名</th>
                  <th>大小</th>
                  <th>修改时间</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {state.files.map((file) => (
                  <tr key={file.path}>
                    <td>
                      <button type="button" className="file-link" onClick={() => vm.openFile(file)}>
                        <FileTypeIcon extension={file.extension} className="file-icon" size={16} />
                        <span>{file.fileName}</span>
                      </button>
                      {file.aiSummary ? <div className="file-sub">{file.aiSummary}</div> : null}
                    </td>
                    <td><span className="badge badge-neutral mono">{file.extension || '无'}</span></td>
                    <td className="num">{formatBytes(file.sizeBytes)}</td>
                    <td className="num" style={{ color: 'var(--ink-secondary)' }}>{formatTime(file.modifiedAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void vm.reveal(file.path)}>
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

export function FileDetailView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<FileDetailViewModel>('FileDetailViewModel');
  const state = useViewModel(vm);
  const file = state.diskFile;
  const mat = state.material;

  const title = file?.fileName ?? mat?.fileName ?? '文件详情';
  const ext = file?.extension ?? mat?.extension ?? '';
  const size = file?.sizeBytes ?? mat?.sizeBytes ?? 0;
  const currentPath = file?.path ?? mat?.currentPath ?? '';
  const originPath = mat?.originPath ?? file?.originPath ?? '无更早来源记录';
  const folderLabel = mat?.folderLabel ?? file?.folderLabel ?? '仍在整理目录';
  const summary = mat?.aiSummary ?? file?.aiSummary;
  const tags = mat?.tags.length ? mat.tags : file?.tags ?? [];

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.goBack()}>
              <ArrowLeftIcon size={14} /> 返回上一页
            </button>
          </div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">文件属性、AI 内容理解摘要与移动轨迹</p>
        </div>
        <div className="header-actions">
          {currentPath ? (
            <button type="button" className="btn btn-sm" onClick={() => void vm.reveal()}>
              <ExternalIcon size={14} /> 在资源管理器中定位
            </button>
          ) : null}
        </div>
      </header>

      {summary ? (
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 13 }}>AI 内容摘要与语义标签</strong>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>{summary}</p>
          {tags.length > 0 ? (
            <div className="row" style={{ gap: 6 }}>
              {tags.map((tag) => (
                <span key={tag} className="badge badge-accent">{tag}</span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="surface">
        <div className="detail-grid">
          <span className="detail-key">扩展名</span>
          <span className="mono">{ext || '无'}</span>

          <span className="detail-key">文件大小</span>
          <span className="num">{formatBytes(size)}</span>

          {file ? (
            <>
              <span className="detail-key">修改时间</span>
              <span className="num">{formatTime(file.modifiedAt)}</span>
            </>
          ) : null}

          <span className="detail-key">所在目录</span>
          <span><span className="badge badge-accent">{folderLabel}</span></span>

          <span className="detail-key">当前路径</span>
          <span className="mono" style={{ wordBreak: 'break-all' }}>{currentPath}</span>

          <span className="detail-key">原始来源</span>
          <span className="mono" style={{ wordBreak: 'break-all', color: 'var(--ink-secondary)' }}>{originPath}</span>

          {mat?.stayReason ? (
            <>
              <span className="detail-key">留置原因</span>
              <span>{mat.stayReason}</span>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function RoundDetailView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<RoundDetailViewModel>('RoundDetailViewModel');
  const state = useViewModel(vm);
  const detail = state.detail;
  const round = detail?.round;

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.goBack()}>
              <ArrowLeftIcon size={14} /> 返回上一页
            </button>
          </div>
          <h1 className="page-title">第 #{state.roundId} 轮整理明细</h1>
          {round ? (
            <p className="page-subtitle">
              {formatTime(round.startedAt)} · 扫描 {round.scanned} · 归档 {round.filed} · 留下 {round.stayed} · 失败 {round.failed}
              {round.instruction ? ` · 指令：「${round.instruction}」` : ''}
            </p>
          ) : null}
        </div>
        <div className="header-actions">
          {round && !round.dryRun && !round.undone && round.filed > 0 ? (
            <button type="button" className="btn btn-primary btn-sm" disabled={state.undoing} onClick={() => void vm.undo()}>
              <UndoIcon size={14} /> {state.undoing ? '正在撤销…' : '一键撤销本轮全部移动'}
            </button>
          ) : null}
          {round?.undone ? <span className="badge badge-info">本轮已撤销回原位</span> : null}
        </div>
      </header>

      <div className="surface-flush">
        {!detail || detail.items.length === 0 ? (
          <div className="empty-state">
            <h3>这一轮没有逐文件记录</h3>
            <p>该轮可能未扫描到有效文件。</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>原文件名</th>
                  <th>动作与归宿</th>
                  <th>重命名变化</th>
                  <th>判断依据 / 结果</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.fileName}</strong></td>
                    <td>{renderActionBadge(item.action, item.folderLabel, round?.dryRun === true)}</td>
                    <td>
                      {item.suggestedName ? (
                        <span className="mono" style={{ color: 'var(--accent-hover)' }}>→ {item.suggestedName}</span>
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>保持原名</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--ink-secondary)' }}>{item.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && detail.moves.length > 0 ? (
        <>
          <h2 className="section-heading">磁盘移动审计轨迹</h2>
          <div className="surface-flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>来源路径</th>
                    <th>归档落点</th>
                    <th>状态</th>
                    <th style={{ textAlign: 'right' }}>定位</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.moves.map((m) => (
                    <tr key={m.id}>
                      <td className="mono" style={{ color: 'var(--ink-secondary)', wordBreak: 'break-all' }}>{m.fromPath}</td>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>{m.toPath}</td>
                      <td>
                        {m.undone ? (
                          <span className="badge badge-info">已撤销</span>
                        ) : m.outcome === 'created' ? (
                          <span className="badge badge-warning">新建「{m.folderLabel}」</span>
                        ) : (
                          <span className="badge badge-success">复用「{m.folderLabel}」</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void vm.reveal(m.undone ? m.fromPath : m.toPath)}
                        >
                          <ExternalIcon size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function renderActionBadge(action: string, folder: string, dryRun: boolean): ReactElement {
  if (action === 'failed') {
    return <span className="badge badge-danger">失败</span>;
  }
  if (action === 'stay') {
    return <span className="badge badge-neutral">留在原地</span>;
  }
  if (dryRun) {
    return <span className="badge badge-info">试运行 → {folder}</span>;
  }
  if (action === 'created' || action === 'create') {
    return <span className="badge badge-warning">新建并归入「{folder}」</span>;
  }
  return <span className="badge badge-success">归入「{folder}」</span>;
}
