import type { ReactElement } from 'react';
import { presetById } from '@shared/filing/models';
import type { DashboardViewModel } from '@shared/viewmodel/DashboardViewModel';
import { ExternalIcon, FolderIcon, PlusIcon, SparklesIcon, UndoIcon } from '../components/Icons';
import { formatTime, truncatePath } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function DashboardView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<DashboardViewModel>('DashboardViewModel');
  const state = useViewModel(vm);
  const preset = presetById(state.modelProvider);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">工作台</h1>
          <p className="page-subtitle">
            本地提取摘要 → AI 统筹生成分拣方案 → 确认微调后安全归档，支持随时撤销
          </p>
        </div>
        <div className="header-actions">
          {state.workspaces.length > 0 ? (
            <select
              className="select"
              style={{ width: 'auto', minWidth: 150 }}
              aria-label="切换工作区"
              value={state.activeWorkspaceId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id > 0) {
                  void vm.switchWorkspace(id);
                }
              }}
            >
              {state.workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  工作区：{ws.name}
                </option>
              ))}
            </select>
          ) : null}
          <button type="button" className="btn btn-sm" onClick={() => vm.toggleAddWorkspace(!state.addingWorkspace)}>
            <PlusIcon size={14} /> 新建工作区
          </button>
          <button
            type="button"
            className={`btn btn-sm ${state.watch.watching ? 'btn-soft' : ''}`}
            onClick={() => void vm.toggleWatch()}
          >
            {state.watch.watching ? '停止静默监视' : '开启静默监视'}
          </button>
        </div>
      </header>

      {state.addingWorkspace ? (
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="row-between">
            <strong>新增整理工作区</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.toggleAddWorkspace(false)}>
              取消
            </button>
          </div>
          <div className="dir-grid">
            <input
              className="input"
              placeholder="工作区名称（如：桌面整理、课程资料）"
              value={state.newWorkspaceName}
              onChange={(e) => vm.setNewWorkspaceName(e.target.value)}
            />
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => void vm.pickNewWorkspaceDir('watch')}>
                待整理：{state.newWatchDir ? truncatePath(state.newWatchDir, 26) : '选择目录'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void vm.pickNewWorkspaceDir('archive')}>
                归档根：{state.newArchiveRoot ? truncatePath(state.newArchiveRoot, 26) : '选择目录'}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void vm.createWorkspace()}>
                创建并切换
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <span className="telemetry-label">待整理文件</span>
          <strong className="telemetry-value">{state.inboxFileCount}</strong>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">真实归档文件夹</span>
          <strong className="telemetry-value">{state.folderCount}</strong>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">已生效习惯记忆</span>
          <strong className="telemetry-value">{state.habitCount}</strong>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">资料库索引数</span>
          <strong className="telemetry-value">{state.indexedCount}</strong>
        </div>
      </div>

      {state.draftPlan ? (
        <div className="draft-banner">
          <div>
            <strong>有一份待审核的分拣方案</strong>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
              共 {state.draftPlan.totalCount} 个文件：计划归档 {state.draftPlan.moveCount} 个、新建目录 {state.draftPlan.newFolderCount} 个、智能重命名 {state.draftPlan.renameCount} 个
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => vm.openDraftPlan()}>
            进入方案审核
          </button>
        </div>
      ) : null}

      <div className="composer-box">
        <div className="dir-grid">
          <div className="dir-field">
            <div className="dir-meta">
              <span className="dir-label">待整理目录（来源）</span>
              <span className="dir-path" title={state.watchDir}>
                {state.watchDir || '尚未选择'}
              </span>
            </div>
            <div className="row" style={{ gap: 4, flexWrap: 'nowrap', flexShrink: 0 }}>
              {state.watchDir ? (
                <button type="button" className="btn btn-ghost btn-sm" title="在资源管理器中打开" onClick={() => void vm.reveal(state.watchDir)}>
                  <ExternalIcon size={14} />
                </button>
              ) : null}
              <button type="button" className="btn btn-sm" onClick={() => void vm.chooseDirectory('watch')}>
                <FolderIcon size={14} /> 更换
              </button>
            </div>
          </div>

          <div className="dir-field">
            <div className="dir-meta">
              <span className="dir-label">归档根目录（去向）</span>
              <span className="dir-path" title={state.archiveRoot}>
                {state.archiveRoot || '尚未选择'}
              </span>
            </div>
            <div className="row" style={{ gap: 4, flexWrap: 'nowrap', flexShrink: 0 }}>
              {state.archiveRoot ? (
                <button type="button" className="btn btn-ghost btn-sm" title="在资源管理器中打开" onClick={() => void vm.reveal(state.archiveRoot)}>
                  <ExternalIcon size={14} />
                </button>
              ) : null}
              <button type="button" className="btn btn-sm" onClick={() => void vm.chooseDirectory('archive')}>
                <FolderIcon size={14} /> 更换
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="dir-label" htmlFor="round-instruction" style={{ display: 'block', marginBottom: 6 }}>
            本轮自然语言整理指令（可选，会与已学习的习惯记忆一起发给 AI）
          </label>
          <input
            id="round-instruction"
            className="input"
            value={state.instruction}
            onChange={(e) => vm.setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !state.planning) {
                void vm.generatePlan();
              }
            }}
            placeholder="例如：把所有数据挖掘相关的课件、PDF 和实验报告归入同一个文件夹，安装包统一放好…"
          />
        </div>

        <div className="row-between">
          <div className="row">
            <span className={`badge ${state.modelReady ? 'badge-success' : 'badge-warning'}`}>
              {state.modelReady ? `模型就绪：${preset.name.split(' ')[0]} · ${state.modelId}` : '未配置模型密钥'}
            </span>
            {!state.modelReady ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.openSettings()}>
                前往配置
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.openHabits()}>
              查看习惯记忆 ({state.habitCount})
            </button>
          </div>
          <div className="row">
            {state.progress.running ? (
              <button type="button" className="btn" onClick={() => void vm.cancelActiveTask()}>
                停止任务
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-primary"
              disabled={state.planning || state.progress.running || !state.ready}
              onClick={() => void vm.generatePlan()}
            >
              <SparklesIcon size={15} />
              {state.planning ? '正在分析文件内容…' : 'AI 扫描并生成分拣方案'}
            </button>
          </div>
        </div>
      </div>

      <h2 className="section-heading">
        <span>最近整理记录</span>
        <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-muted)' }}>
          每轮正式整理均可一键撤销回原路径
        </span>
      </h2>

      <div className="surface-flush">
        {state.rounds.length === 0 ? (
          <div className="empty-state">
            <h3>还没有执行过整理</h3>
            <p>点击上方「AI 扫描并生成分拣方案」，先查看每个文件的归宿建议与内容摘要，确认无误后再移动。</p>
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
                        <span className="badge badge-success">已归档</span>
                      )}
                    </td>
                    <td className="num">{round.scanned}</td>
                    <td className="num">{round.filed}</td>
                    <td className="num">{round.stayed}</td>
                    <td className="num">{round.failed}</td>
                    <td style={{ color: 'var(--ink-secondary)', maxWidth: 220 }}>{round.instruction || '—'}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {!round.dryRun && !round.undone && round.filed > 0 ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={state.undoingRoundId === round.id}
                          onClick={() => void vm.undoRound(round.id)}
                        >
                          <UndoIcon size={13} /> 撤销
                        </button>
                      ) : null}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.openRound(round.id)}>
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
