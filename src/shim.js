import { Buffer } from 'buffer';
const process = { env: {}, nextTick: (f, ...a) => queueMicrotask(() => f(...a)), browser: true, version: '', versions: {}, emitWarning() {} };
export { Buffer, process };
