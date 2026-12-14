import './styles/main.css';
import { initStudioApp } from './ui/app';

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    void initStudioApp();
  });
} else {
  void initStudioApp();
}
