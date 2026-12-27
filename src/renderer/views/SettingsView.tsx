import type { ReactElement } from 'react';
import { presetById, type ModelProviderId, type RenameMode, type WatchMode } from '@shared/filing/models';
import type { SettingsViewModel } from '@shared/viewmodel/SettingsViewModel';
import { CheckIcon, EyeIcon, SparklesIcon } from '../components/Icons';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function SettingsView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<SettingsViewModel>('SettingsViewModel');
  const state = useViewModel(vm);
  const preset = presetById(state.provider);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-subtitle">配置通用 OpenAI 兼容模型接口（首选 Qwen 通义千问）、内容读取隐私与重命名策略</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={() => vm.openWizard()}>
            打开初次引导向导
          </button>
        </div>
      </header>

      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
        onSubmit={(e) => {
          e.preventDefault();
          void vm.save();
        }}
      >
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="section-heading" style={{ marginTop: 0 }}>
            <span>通用大模型接口（OpenAI 兼容协议）</span>
            <span className={`badge ${state.hasKey ? 'badge-success' : 'badge-warning'}`}>
              {state.hasKey ? `密钥已配置 ${state.maskedKey}` : '未配置密钥'}
            </span>
          </h2>

          <div className="form-grid">
            <label className="form-label" htmlFor="set-provider">接口预设</label>
            <div>
              <select
                id="set-provider"
                className="select"
                value={state.provider}
                onChange={(e) => vm.selectProvider(e.target.value as ModelProviderId)}
              >
                {state.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="form-help">{preset.description}</p>
            </div>

            <label className="form-label" htmlFor="set-baseurl">接口地址 (Base URL)</label>
            <div>
              <input
                id="set-baseurl"
                className="input mono"
                value={state.baseUrl}
                onChange={(e) => vm.setBaseUrl(e.target.value)}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
              />
              <p className="form-help">支持阿里云百炼、DeepSeek、OpenAI、硅基流动、本机 Ollama 或任意中转兼容地址。</p>
            </div>

            <label className="form-label" htmlFor="set-model">模型名称 (Model ID)</label>
            <div>
              <input
                id="set-model"
                className="input mono"
                list="settings-model-choices"
                value={state.modelId}
                onChange={(e) => vm.setModelId(e.target.value)}
                placeholder="qwen-plus"
              />
              <datalist id="settings-model-choices">
                {preset.models.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </datalist>
              <p className="form-help">可直接从推荐列表选择，也可自由输入该平台支持的任意模型名称。</p>
            </div>

            <label className="form-label" htmlFor="set-secret">API 密钥</label>
            <div>
              <input
                id="set-secret"
                type="password"
                className="input"
                autoComplete="off"
                value={state.secretInput}
                onChange={(e) => vm.setSecretInput(e.target.value)}
                placeholder={
                  state.hasKey
                    ? `已保存（${state.maskedKey || '环境变量'}），留空保存将保留原密钥`
                    : preset.requiresKey
                      ? '输入新的 API Key（仅加密存储于本机 SQLite）'
                      : '本机 Ollama 无需密钥'
                }
              />
              <div className="row" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={state.testing}
                  onClick={() => void vm.testConnection()}
                >
                  <SparklesIcon size={14} /> {state.testing ? '正在探测…' : '测试连通性'}
                </button>
                {state.testMessage ? (
                  <span className={`badge ${state.testOk ? 'badge-success' : state.testOk === false ? 'badge-danger' : 'badge-neutral'}`}>
                    {state.testMessage}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="section-heading" style={{ marginTop: 0 }}>
            <span className="row" style={{ gap: 6 }}>
              <EyeIcon size={15} /> 智能内容理解与分拣策略
            </span>
          </h2>

          <div className="form-grid">
            <label className="form-label">本地内容摘要读取</label>
            <div>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={state.readContent}
                  onChange={(e) => vm.setReadContent(e.target.checked)}
                />
                <span>允许提取文档前段少量正文摘要（PDF / DOCX / PPTX / XLSX / TXT / 代码）</span>
              </label>
              <p className="form-help">关闭后仅发送文件名、扩展名、大小与元信息标题，不读取任何正文内容。</p>
            </div>

            {state.readContent ? (
              <>
                <label className="form-label" htmlFor="set-excerpt">单文件摘要上限</label>
                <div className="row">
                  <input
                    id="set-excerpt"
                    type="range"
                    min={200}
                    max={1500}
                    step={100}
                    value={state.maxExcerptChars}
                    onChange={(e) => vm.setMaxExcerptChars(Number(e.target.value))}
                    style={{ width: 220 }}
                  />
                  <span className="badge badge-neutral num">{state.maxExcerptChars} 字符</span>
                </div>
              </>
            ) : null}

            <label className="form-label" htmlFor="set-rename">智能重命名建议</label>
            <div>
              <select
                id="set-rename"
                className="select"
                value={state.renameMode}
                onChange={(e) => vm.setRenameMode(e.target.value as RenameMode)}
              >
                <option value="meaningless_only">仅对无意义/乱码文件名给出建议（推荐）</option>
                <option value="all">为所有命名不清晰的文件提供规范化建议</option>
                <option value="off">关闭重命名建议，始终保留原文件名</option>
              </select>
              <p className="form-help">所有重命名建议均会在「分拣方案」页逐条展示并允许手动取消。</p>
            </div>

            <label className="form-label" htmlFor="set-watch-mode">静默监视触发动作</label>
            <div className="row">
              <select
                id="set-watch-mode"
                className="select"
                style={{ width: 'auto', minWidth: 240 }}
                value={state.watchMode}
                onChange={(e) => vm.setWatchMode(e.target.value as WatchMode)}
              >
                <option value="plan">安静后自动生成待审核方案并提醒（安全推荐）</option>
                <option value="auto">安静后自动归档（仍支持处理记录一键撤销）</option>
              </select>
              <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>安静等待</span>
              <input
                type="number"
                className="input num"
                style={{ width: 76 }}
                min={1}
                max={60}
                value={state.watchQuietMinutes}
                onChange={(e) => vm.setWatchQuietMinutes(Number(e.target.value))}
              />
              <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>分钟</span>
            </div>

            <label className="form-label" htmlFor="set-hint">长期附加偏好说明</label>
            <div>
              <textarea
                id="set-hint"
                className="textarea"
                value={state.filingHint}
                onChange={(e) => vm.setFilingHint(e.target.value)}
                placeholder="可选：补充一条长期生效的整体偏好，它会与「整理习惯记忆」一起提交给模型。"
              />
            </div>
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={state.saving}>
            <CheckIcon size={15} /> {state.saving ? '正在保存…' : '保存全部设置'}
          </button>
        </div>
      </form>
    </section>
  );
}
