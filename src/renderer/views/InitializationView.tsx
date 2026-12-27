import type { ReactElement } from 'react';
import { presetById, type ModelProviderId } from '@shared/filing/models';
import type { InitializationViewModel } from '@shared/viewmodel/InitializationViewModel';
import { BrandIcon, CheckIcon, FolderIcon, SparklesIcon } from '../components/Icons';
import { useViewModel } from '../hooks/useViewModel';
import type { PageComponentProps } from '../services/ViewLocator';

export function InitializationView({ locator }: PageComponentProps): ReactElement {
  const vm = locator.resolve<InitializationViewModel>('InitializationViewModel');
  const state = useViewModel(vm);
  const currentPreset = presetById(state.provider);

  return (
    <div className="wizard-shell">
      <div className="wizard-card">
        <div className="row-between">
          <div className="row">
            <div className="brand-mark">
              <BrandIcon size={18} />
            </div>
            <div>
              <h1 className="page-title" style={{ fontSize: 18 }}>欢迎使用分拣匣</h1>
              <p className="page-subtitle" style={{ marginTop: 2 }}>
                先生成方案审核、再安全执行与一键撤销的本地 AI 文件整理台
              </p>
            </div>
          </div>
          <div className="step-dots">
            <span className={`step-pill ${state.step === 1 ? 'active' : ''}`}>1. 目录</span>
            <span className={`step-pill ${state.step === 2 ? 'active' : ''}`}>2. 模型</span>
          </div>
        </div>

        {state.error ? <div className="badge badge-danger">{state.error}</div> : null}

        {state.step === 1 ? (
          <>
            <div className="form-grid">
              <label className="form-label" htmlFor="init-ws-name">工作区名称</label>
              <div>
                <input
                  id="init-ws-name"
                  className="input"
                  value={state.workspaceName}
                  onChange={(e) => vm.setWorkspaceName(e.target.value)}
                  placeholder="例如：日常下载、桌面整理、课程资料"
                />
              </div>

              <label className="form-label">待整理目录</label>
              <div className="dir-field">
                <div className="dir-meta">
                  <span className="dir-path">{state.watchDir || '尚未选择（例如系统下载目录）'}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => void vm.pickDirectory('watch')}>
                  <FolderIcon size={14} /> 选择
                </button>
              </div>

              <label className="form-label">归档根目录</label>
              <div className="dir-field">
                <div className="dir-meta">
                  <span className="dir-path">{state.archiveRoot || '尚未选择（整理后的子目录将存放于此）'}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => void vm.pickDirectory('archive')}>
                  <FolderIcon size={14} /> 选择
                </button>
              </div>
            </div>

            <div className="row-between" style={{ paddingTop: 6 }}>
              <button type="button" className="btn btn-ghost" onClick={() => vm.skipToMain()}>
                稍后配置，直接进入
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!state.watchDir || !state.archiveRoot}
                onClick={() => vm.setStep(2)}
              >
                下一步：配置模型接口
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="form-grid">
              <label className="form-label" htmlFor="init-provider">模型提供方</label>
              <div>
                <select
                  id="init-provider"
                  className="select"
                  value={state.provider}
                  onChange={(e) => vm.setProvider(e.target.value as ModelProviderId)}
                >
                  {state.presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <p className="form-help">{currentPreset.description}</p>
              </div>

              <label className="form-label" htmlFor="init-baseurl">接口地址 (Base URL)</label>
              <input
                id="init-baseurl"
                className="input mono"
                value={state.baseUrl}
                onChange={(e) => vm.setBaseUrl(e.target.value)}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
              />

              <label className="form-label" htmlFor="init-model">模型名称</label>
              <div>
                <input
                  id="init-model"
                  className="input mono"
                  list="init-model-list"
                  value={state.modelId}
                  onChange={(e) => vm.setModelId(e.target.value)}
                  placeholder="qwen-plus"
                />
                <datalist id="init-model-list">
                  {currentPreset.models.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </datalist>
              </div>

              <label className="form-label" htmlFor="init-key">API 密钥</label>
              <div>
                <input
                  id="init-key"
                  type="password"
                  className="input"
                  value={state.secret}
                  onChange={(e) => vm.setSecret(e.target.value)}
                  placeholder={state.hasKey ? '已保存密钥，留空沿用' : currentPreset.requiresKey ? '输入 API Key（仅存本机）' : '本机接口可留空'}
                />
                <div className="row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={state.testing}
                    onClick={() => void vm.testConnection()}
                  >
                    <SparklesIcon size={14} /> {state.testing ? '测试中…' : '测试连接'}
                  </button>
                  {state.testMessage ? (
                    <span className={`badge ${state.testOk ? 'badge-success' : state.testOk === false ? 'badge-danger' : 'badge-neutral'}`}>
                      {state.testMessage}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="row-between" style={{ paddingTop: 6 }}>
              <button type="button" className="btn" onClick={() => vm.setStep(1)}>
                上一步
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={state.loading}
                onClick={() => void vm.complete()}
              >
                <CheckIcon size={15} /> 完成并进入工作台
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
