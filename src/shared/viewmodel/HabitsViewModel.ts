import type { IAlertService, IHabitService } from '@shared/services/interfaces';
import type { UserHabit } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface HabitsState extends ViewModelBaseState {
  habits: UserHabit[];
  learning: boolean;
  creating: boolean;
  draftTitle: string;
  draftRule: string;
  editingId: number | null;
  editTitle: string;
  editRule: string;
}

/**
 * 整理习惯自学习与记忆管理视图模型。
 */
export class HabitsViewModel extends ViewModelBase<void, HabitsState> {
  constructor(
    private readonly habits: IHabitService,
    private readonly alerts: IAlertService
  ) {
    super({
      loading: false,
      error: null,
      habits: [],
      learning: false,
      creating: false,
      draftTitle: '',
      draftRule: '',
      editingId: null,
      editTitle: '',
      editRule: ''
    });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const list = await this.habits.listHabits();
      this.setState({ habits: list, loading: false });
    } catch (error) {
      this.captureError(error, '加载整理习惯失败');
    }
  }

  toggleCreate(creating: boolean): void {
    this.setState({ creating, draftTitle: '', draftRule: '' });
  }

  setDraftTitle(draftTitle: string): void {
    this.setState({ draftTitle });
  }

  setDraftRule(draftRule: string): void {
    this.setState({ draftRule });
  }

  async create(): Promise<void> {
    const { draftTitle, draftRule } = this.getState();
    if (!draftTitle.trim() || !draftRule.trim()) {
      this.alerts.notify('warning', '请填写习惯标题与具体规则描述');
      return;
    }
    try {
      await this.habits.createHabit({ title: draftTitle.trim(), ruleText: draftRule.trim(), enabled: true });
      this.setState({ creating: false, draftTitle: '', draftRule: '' });
      this.alerts.notify('success', '已添加整理习惯');
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '添加失败', error instanceof Error ? error.message : undefined);
    }
  }

  startEdit(habit: UserHabit): void {
    this.setState({ editingId: habit.id, editTitle: habit.title, editRule: habit.ruleText });
  }

  cancelEdit(): void {
    this.setState({ editingId: null, editTitle: '', editRule: '' });
  }

  setEditTitle(editTitle: string): void {
    this.setState({ editTitle });
  }

  setEditRule(editRule: string): void {
    this.setState({ editRule });
  }

  async saveEdit(): Promise<void> {
    const { editingId, editTitle, editRule } = this.getState();
    if (editingId === null || !editTitle.trim() || !editRule.trim()) {
      return;
    }
    try {
      await this.habits.updateHabit(editingId, { title: editTitle.trim(), ruleText: editRule.trim() });
      this.setState({ editingId: null });
      this.alerts.notify('success', '习惯已更新');
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '更新失败', error instanceof Error ? error.message : undefined);
    }
  }

  async toggleEnabled(habit: UserHabit): Promise<void> {
    try {
      await this.habits.updateHabit(habit.id, { enabled: !habit.enabled });
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '切换状态失败', error instanceof Error ? error.message : undefined);
    }
  }

  async remove(id: number): Promise<void> {
    try {
      await this.habits.deleteHabit(id);
      this.alerts.notify('info', '已删除该习惯');
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '删除失败', error instanceof Error ? error.message : undefined);
    }
  }

  async learnFromArchive(): Promise<void> {
    this.setState({ learning: true });
    try {
      const res = await this.habits.learnFromArchive();
      this.setState({ learning: false, habits: res.habits });
      this.alerts.notify('success', res.summary);
    } catch (error) {
      this.setState({ learning: false });
      this.alerts.notify('error', '归纳现有归档失败', error instanceof Error ? error.message : undefined);
    }
  }
}
