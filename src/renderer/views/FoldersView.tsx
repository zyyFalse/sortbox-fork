import type { ReactElement } from 'react';
import type { FoldersViewModel } from '@shared/viewmodel/FoldersViewModel';
import { ExternalIcon, FolderIcon, SparklesIcon } from '../components/Icons';
import { formatTime } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function FoldersView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<FoldersViewModel>('FoldersViewModel');
  const state = useViewModel(vm);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">归档目录</h1>
          <p className="page-subtitle mono">{state.archiveRoot || '尚未选择归档根目录'}</p>
        </div>
        <div className="header-actions">
          {state.archiveRoot ? (
            <button type="button" className="btn btn-sm" onClick={() => void vm.reveal(state.archiveRoot)}>
              <ExternalIcon size={14} /> 打开归档根
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={state.learning || state.folders.length === 0}
            onClick={() => void vm.learnHabitsFromArchive()}
          >
            <SparklesIcon size={14} />
            {state.learning ? '正在归纳目录风格…' : '从现有目录学习我的习惯'}
          </button>
        </div>
      </header>

      <div className="surface-flush">
        {state.folders.length === 0 ? (
          <div className="empty-state">
            <h3>归档根目录里还没有子文件夹</h3>
            <p>执行一次 AI 分拣方案后，程序会在归档根目录下建立并复用真实子文件夹；已有的真实目录也会自动同步显示在这里。</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>文件夹名称</th>
                  <th>示例文件</th>
                  <th>文件数</th>
                  <th>更新时间</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {state.folders.map((folder) => (
                  <tr key={folder.directory}>
                    <td>
                      <button type="button" className="file-link" onClick={() => vm.openFolder(folder.directory)}>
                        <FolderIcon size={16} className="file-icon" />
                        <span>{folder.label}</span>
                      </button>
                    </td>
                    <td style={{ color: 'var(--ink-secondary)', maxWidth: 360 }}>
                      {folder.sampleFiles.length > 0 ? folder.sampleFiles.slice(0, 3).join('、') : '空文件夹'}
                    </td>
                    <td className="num">
                      <span className="badge badge-neutral">{folder.fileCount} 个</span>
                    </td>
                    <td className="num" style={{ color: 'var(--ink-secondary)' }}>
                      {formatTime(folder.createdAt)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void vm.reveal(folder.directory)}
                      >
                        <ExternalIcon size={14} /> 打开
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => vm.openFolder(folder.directory)}
                      >
                        查看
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
