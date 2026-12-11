import { LEVELS } from '../content/levels';
import { LocalMetrics } from '../metrics/local-metrics';

export const metricsExperiment = new URLSearchParams(location.search).get('metrics') === 'local';
export const metrics = new LocalMetrics(LEVELS.map((level) => level.id));

// 返回缓存可能保留整个 JS 堆；页面离开时主动清空，而非等待垃圾回收。
window.addEventListener('pagehide', () => metrics.revoke());
