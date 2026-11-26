import './game/styles.css';
import { mountSproutalkApp } from './game/app';

const app = document.getElementById('app');
if (app) {
  mountSproutalkApp(app);
  app.dataset.ready = 'true';
}
