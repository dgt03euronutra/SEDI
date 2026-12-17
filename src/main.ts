import './styles.scss';
import { initSedi } from './sedi';

const app = document.querySelector<HTMLDivElement>('#app');

if (app) void initSedi(app);
