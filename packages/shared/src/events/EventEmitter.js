export class EventEmitter {
  constructor() {
    this.listeners = {};
  }

  on(event, handler) {
    if (!this.listeners[event]) {
      this.listeners[event] = new Set();
    }
    this.listeners[event].add(handler);
  }

  off(event, handler) {
    const set = this.listeners[event];
    if (set) {
      set.delete(handler);
    }
  }

  emit(event, payload) {
    const set = this.listeners[event];
    if (!set) {
      return;
    }
    set.forEach((handler) => handler(payload));
  }
}
