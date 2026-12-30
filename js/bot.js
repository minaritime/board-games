// 봇에게 수를 물어본다. 바둑 고급·프로는 일꾼 여럿이 나눠 읽고 결과를 합친다.
import { mergeBaduk } from './ai/baduk-ai.js';
import { replay } from './registry.js';

const MAX_WORKERS = 6;
const crew = () => Math.max(1, Math.min(MAX_WORKERS, (navigator.hardwareConcurrency || 2) - 1));

export class Bot {
  constructor() {
    this.workers = [];
    this.seq = 0;
    this.waiting = new Map();
  }

  worker(i) {
    if (!this.workers[i]) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { this.waiting.get(data.id)?.resolve(data.value); this.waiting.delete(data.id); };
      w.onerror = (e) => { for (const job of this.waiting.values()) job.reject(new Error(e.message || '봇 오류')); this.waiting.clear(); };
      this.workers[i] = w;
    }
    return this.workers[i];
  }

  ask(i, request) {
    this.seq += 1;
    const id = this.seq;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker(i).postMessage({ ...request, id });
    });
  }

  async move(request) {
    if (request.game !== 'baduk' || request.level < 2) return this.ask(0, { ...request, task: 'move' });
    const count = request.level === 3 ? crew() : 1;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => this.ask(i, { ...request, task: 'search' })));
    return mergeBaduk(replay('baduk', request.config, request.moves), request.level, parts);
  }

  judge(request) { return this.ask(0, { ...request, task: 'judge' }); }

  /** 생각 중이던 것을 버린다. */
  cancel() {
    if (!this.waiting.size) return;
    for (const w of this.workers) w?.terminate();
    this.workers = [];
    this.waiting.clear();
  }
}
