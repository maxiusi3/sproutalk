import './woz/styles.css';
import { mountWozApp } from './woz/app';

const app = document.getElementById('app');
if (app) {
  mountWozApp(app);
  app.dataset.ready = 'true';
}
