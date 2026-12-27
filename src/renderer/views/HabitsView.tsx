import type { ReactElement } from 'react';
import type { HabitSource } from '@shared/types/api';
import type { HabitsViewModel } from '@shared/viewmodel/HabitsViewModel';
import { PlusIcon, SparklesIcon, TrashIcon } from '../components/Icons';
import { formatTime } from '../format';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

function sourceLabel(source: HabitSource): { text: string; cls: string } {
  if (source === 'learned') {
    return { text: '从修改自动学习', cls: 'badge-accent' };
  }
  if (source === 'archive') {
    return { text: '从归档目录归纳', cls: 'badge-info' };
  }
  return { text: '手动添加', cls: 'badge-neutral' };
}

export function HabitsView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<HabitsViewModel>('HabitsViewModel');
  const state = useViewModel(vm);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">整理习惯记忆</h1>
          <p className="page-subtitle">
            Agent 会从你的方案微调和现有归档目录中持续总结偏好，并在后续分拣中优先遵循已启用的习惯
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={state.learning}
            onClick={() => void vm.learnFromArchive()}
          >
            <SparklesIcon size={14} /> {state.learning ? '正在归纳…' : '扫描现有归档自动学习'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => vm.toggleCreate(!state.creating)}>
            <PlusIcon size={14} /> 添加习惯
          </button>
        </div>
      </header>

      {state.creating ? (
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong>添加一条个人整理习惯</strong>
          <input
            className="input"
            placeholder="习惯标题（例如：课程课件按学科归档）"
            value={state.draftTitle}
            onChange={(e) => vm.setDraftTitle(e.target.value)}
          />
          <textarea
            className="textarea"
            placeholder="用自然语言说明规则（例如：所有包含数据挖掘、机器学习字样的 PDF/PPT 优先放进对应课程文件夹，而不是通用文档目录）"
            value={state.draftRule}
            onChange={(e) => vm.setDraftRule(e.target.value)}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm" onClick={() => vm.toggleCreate(false)}>
              取消
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void vm.create()}>
              保存习惯
            </button>
          </div>
        </div>
      ) : null}

      {state.habits.length === 0 ? (
        <div className="surface">
          <div className="empty-state">
            <h3>还没有总结出整理习惯</h3>
            <p>
              你可以点击右上角「扫描现有归档自动学习」让 AI 读懂你已有的文件夹风格，或在分拣方案中微调并执行后由 Agent 自动总结。
            </p>
          </div>
        </div>
      ) : (
        <div className="habit-list">
          {state.habits.map((habit) => {
            const badge = sourceLabel(habit.source);
            const isEditing = state.editingId === habit.id;
            return (
              <div key={habit.id} className={`habit-item ${habit.enabled ? '' : 'disabled'}`}>
                {isEditing ? (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input
                      className="input"
                      value={state.editTitle}
                      onChange={(e) => vm.setEditTitle(e.target.value)}
                    />
                    <textarea
                      className="textarea"
                      value={state.editRule}
                      onChange={(e) => vm.setEditRule(e.target.value)}
                    />
                    <div className="row">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void vm.saveEdit()}>
                        保存修改
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => vm.cancelEdit()}>
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ flex: 1 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <strong>{habit.title}</strong>
                        <span className={`badge ${badge.cls}`}>{badge.text}</span>
                        <span className="num" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          已生效 {habit.appliedCount} 次 · 更新于 {formatTime(habit.updatedAt)}
                        </span>
                      </div>
                      <p style={{ margin: '6px 0 0', color: 'var(--ink-secondary)' }}>{habit.ruleText}</p>
                    </div>
                    <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${habit.enabled ? 'btn-soft' : ''}`}
                        onClick={() => void vm.toggleEnabled(habit)}
                      >
                        {habit.enabled ? '已启用' : '已停用'}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.startEdit(habit)}>
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        title="删除习惯"
                        onClick={() => void vm.remove(habit.id)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
