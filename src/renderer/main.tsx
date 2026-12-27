import { createRoot } from 'react-dom/client';
import { bootstrapApp, createIpcBundle } from './AppBootstrap';
import './styles/app.css';

const bridge = window.sortbox;
const root = document.getElementById('root');

if (root && bridge) {
  const started = bootstrapApp(createIpcBundle(bridge));
  bridge.onNotice((notice) => started.mainVm.noteExternalNotice(notice));
  bridge.onProgress((progress) => {
    started.mainVm.noteProgress(progress);
    started.dashboardVm.updateProgress(progress);
  });
  createRoot(root).render(started.view);
}
