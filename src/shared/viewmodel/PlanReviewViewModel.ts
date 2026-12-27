import { ContentNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService } from '@shared/navigation/services';
import type { IAlertService, IHabitService, IPlanService } from '@shared/services/interfaces';
import type { PlanDetail, PlanItem, PlanItemPatch } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface PlanReviewState extends ViewModelBaseState {
  plan: PlanDetail | null;
  filter: 'all' | 'move' | 'new_folder' | 'rename' | 'stay';
  executing: boolean;
  dryRun: boolean;
  learnAfterExecute: boolean;
  learning: boolean;
  editingItemId: number | null;
}

/**
 * AI 分拣方案审核视图模型（Human-in-the-loop 核心页面）。
 * 支持按 planId 参数加载，逐条调整目标目录/重命名、合并重复新建目录、安全执行并自动学习用户习惯。
 */
export class PlanReviewViewModel extends ViewModelBase<number | undefined, PlanReviewState> {
  private targetPlanId: number | undefined;

  constructor(
    private readonly plans: IPlanService,
    private readonly habits: IHabitService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({
      loading: false,
      error: null,
      plan: null,
      filter: 'all',
      executing: false,
      dryRun: false,
      learnAfterExecute: true,
      learning: false,
      editingItemId: null
    });
  }

  override setParameter(planId?: number): void {
    this.targetPlanId = planId;
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const plan =
        typeof this.targetPlanId === 'number'
          ? await this.plans.getPlan(this.targetPlanId)
          : await this.plans.getActivePlan();
      this.setState({ plan, loading: false, error: null });
    } catch (error) {
      this.captureError(error, '加载分拣方案失败');
    }
  }

  setFilter(filter: PlanReviewState['filter']): void {
    this.setState({ filter });
  }

  setDryRun(dryRun: boolean): void {
    this.setState({ dryRun });
  }

  setLearnAfterExecute(learnAfterExecute: boolean): void {
    this.setState({ learnAfterExecute });
  }

  setEditingItem(editingItemId: number | null): void {
    this.setState({ editingItemId });
  }

  filteredItems(): PlanItem[] {
    const { plan, filter } = this.getState();
    if (!plan) {
      return [];
    }
    if (filter === 'all') {
      return plan.items;
    }
    if (filter === 'move') {
      return plan.items.filter((item) => item.action === 'move');
    }
    if (filter === 'new_folder') {
      return plan.items.filter((item) => item.action === 'move' && item.isNewFolder);
    }
    if (filter === 'rename') {
      return plan.items.filter((item) => Boolean(item.suggestedName));
    }
    return plan.items.filter((item) => item.action === 'stay');
  }

  newFolders(): Array<{ label: string; count: number }> {
    const plan = this.getState().plan;
    if (!plan) {
      return [];
    }
    const counts = new Map<string, number>();
    for (const item of plan.items) {
      if (item.action === 'move' && item.isNewFolder && item.targetFolder) {
        counts.set(item.targetFolder, (counts.get(item.targetFolder) ?? 0) + 1);
      }
    }
    return [...counts.entries()].map(([label, count]) => ({ label, count }));
  }

  async patchItem(itemId: number, patch: PlanItemPatch): Promise<void> {
    const plan = this.getState().plan;
    if (!plan) {
      return;
    }
    try {
      const updated = await this.plans.updatePlanItem(plan.id, itemId, patch);
      this.setState({ plan: updated });
    } catch (error) {
      this.alerts.notify('error', '更新条目失败', error instanceof Error ? error.message : undefined);
    }
  }

  async mergeNewFolder(fromLabel: string, toLabel: string): Promise<void> {
    const plan = this.getState().plan;
    if (!plan || !toLabel.trim() || fromLabel === toLabel.trim()) {
      return;
    }
    try {
      const updated = await this.plans.mergeNewFolder(plan.id, fromLabel, toLabel.trim());
      this.setState({ plan: updated });
      this.alerts.notify('success', `已将「${fromLabel}」合并至「${toLabel.trim()}」`);
    } catch (error) {
      this.alerts.notify('error', '合并目录失败', error instanceof Error ? error.message : undefined);
    }
  }

  async setAllChecked(checked: boolean): Promise<void> {
    const plan = this.getState().plan;
    if (!plan) {
      return;
    }
    const updated = await this.plans.setAllChecked(plan.id, checked);
    this.setState({ plan: updated });
  }

  async setAllRename(applyRename: boolean): Promise<void> {
    const plan = this.getState().plan;
    if (!plan) {
      return;
    }
    const updated = await this.plans.setAllRename(plan.id, applyRename);
    this.setState({ plan: updated });
  }

  async regenerate(instruction?: string): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const next = await this.plans.generatePlan(instruction);
      this.targetPlanId = next.id;
      this.setState({ plan: next, loading: false });
      this.alerts.notify('success', `已重新分析 ${next.totalCount} 个文件`);
    } catch (error) {
      this.captureError(error, '重新生成方案失败');
      this.alerts.notify('error', '生成方案失败', error instanceof Error ? error.message : undefined);
    }
  }

  async execute(): Promise<void> {
    const { plan, dryRun, learnAfterExecute } = this.getState();
    if (!plan) {
      return;
    }
    this.setState({ executing: true, error: null });
    try {
      const round = await this.plans.executePlan(plan.id, dryRun);
      this.setState({ executing: false });
      if (!dryRun && learnAfterExecute) {
        await this.learnHabitsSilently(plan.id);
      }
      this.alerts.notify(
        'success',
        dryRun
          ? `试运行完成：模拟归档 ${round.stayed} / 扫描 ${round.scanned}`
          : `整理完成：归档 ${round.filed}，留下 ${round.stayed}${round.failed ? `，失败 ${round.failed}` : ''}`,
        dryRun ? '未移动任何磁盘文件' : '可在处理记录中随时一键撤销'
      );
      this.targetPlanId = undefined;
      await this.refresh();
      this.contentNav.pushContent(ContentNavigationConstant.ROUND_DETAIL, round.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : '执行方案失败';
      this.setState({ executing: false, error: message });
      this.alerts.notify('error', '执行方案失败', message);
    }
  }

  async learnFromCurrentPlan(): Promise<void> {
    const plan = this.getState().plan;
    if (!plan) {
      return;
    }
    this.setState({ learning: true });
    try {
      const res = await this.habits.learnFromPlan(plan.id);
      this.setState({ learning: false });
      this.alerts.notify('success', res.summary);
    } catch (error) {
      this.setState({ learning: false });
      this.alerts.notify('error', '总结习惯失败', error instanceof Error ? error.message : undefined);
    }
  }

  private async learnHabitsSilently(planId: number): Promise<void> {
    try {
      const res = await this.habits.learnFromPlan(planId);
      if (res.added > 0 || res.updated > 0) {
        this.alerts.notify('info', '已更新你的整理习惯记忆', res.summary);
      }
    } catch {
      // 习惯提炼失败不影响已完成的归档流程
    }
  }
}
