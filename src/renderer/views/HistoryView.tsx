import type { ReactElement } from 'react';
import type { HistoryViewModel } from '@shared/viewmodel/HistoryViewModel';
import { UndoIcon } from '../components/Icons';
import { formatTime } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function HistoryView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<HistoryViewModel>('HistoryViewModel');
  const state = useViewModel(vm);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">处理记录</h1>
          <p className="page-subtitle">每次正式整理都会记录完整移动轨迹，支持随时一键撤销回原路径并清理空目录</p>
        </div>
      </header>

      <div className="surface-flush">
        {state.rounds.length === 0 ? (
          <div className="empty-state">
            <h3>还没有整理历史</h3>
            <p>在工作台生成分拣方案并确认执行后，每一轮的归档明细和撤销入口都会显示在这里。</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>状态</th>
                  <th>扫描</th>
                  <th>归档</th>
                  <th>留下</th>
                  <th>失败</th>
                  <th>指令备注</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {state.rounds.map((round) => (
                  <tr key={round.id}>
                    <td className="num">{formatTime(round.startedAt)}</td>
                    <td>
                      {round.undone ? (
                        <span className="badge badge-info">已撤销</span>
                      ) : round.dryRun ? (
                        <span className="badge badge-neutral">试运行</span>
                      ) : round.failed > 0 ? (
                        <span className="badge badge-warning">部分失败</span>
                      ) : (
                        <span className="badge badge-success">正式归档</span>
                      )}
                    </td>
                    <td className="num">{round.scanned}</td>
                    <td className="num">{round.filed}</td>
                    <td className="num">{round.stayed}</td>
                    <td className="num">{round.failed}</td>
                    <td style={{ color: 'var(--ink-secondary)', maxWidth: 240 }}>{round.instruction || '—'}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {!round.dryRun && !round.undone && round.filed > 0 ? (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={state.undoingRoundId === round.id}
                          onClick={() => void vm.undoRound(round.id)}
                        >
                          <UndoIcon size={13} /> {state.undoingRoundId === round.id ? '撤销中…' : '一键撤销'}
                        </button>
                      ) : null}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.openRound(round.id)}>
                        查看明细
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
