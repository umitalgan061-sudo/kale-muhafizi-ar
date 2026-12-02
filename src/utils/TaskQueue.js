// TaskQueue: lightweight serial async task runner with concurrency control
// Used to serialize AR model loading, physics init and asset streaming so the
// main thread never blocks on two heavy jobs at once.
export class TaskQueue {
  constructor({ concurrency = 1 } = {}) {
    this.concurrency = Math.max(1, concurrency | 0);
    this.running = 0;
    this.queue = [];
  }

  add(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this._drain();
    });
  }

  _drain() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const { task, resolve, reject } = this.queue.shift();
      this.running++;
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          this.running--;
          this._drain();
        });
    }
  }

  get pending() {
    return this.queue.length + this.running;
  }

  clear() {
    this.queue.length = 0;
  }
}