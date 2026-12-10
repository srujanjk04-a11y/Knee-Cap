// Two sources with the same shape: the real knee cap and a demo.
// The knee cap uses Classic Bluetooth (serial), read through the Web Serial API.
import { parseLine } from './parse.js';

const SERIAL_PORT_PROFILE = '00001101-0000-1000-8000-00805f9b34fb';

export const bluetoothSupported = () => typeof navigator !== 'undefined' && !!navigator.serial;

export async function connectBluetooth(onMessage, onDisconnect) {
  // Lists paired Bluetooth serial devices only.
  const port = await navigator.serial.requestPort({
    filters: [{ bluetoothServiceClassId: SERIAL_PORT_PROFILE }],
  });
  await port.open({ baudRate: 115200 });
  const reader = port.readable.getReader();

  async function readLines() {
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/[\r\n]+/);
        buffer = lines.pop();
        for (const line of lines) {
          const message = parseLine(line);
          if (message) onMessage(message);
        }
      }
    } catch {
      // The link dropped (ESP32 switched off or out of range).
    }
    reader.releaseLock();
    await port.close().catch(() => {});
    onDisconnect();
  }
  readLines();

  return {
    name: 'Knee cap',
    async calibrate() {
      const writer = port.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode('C\r\n'));
      } finally {
        writer.releaseLock();
      }
    },
    disconnect: () => reader.cancel().catch(() => {}),
  };
}

export function connectDemo(onMessage) {
  const start = Date.now();
  const timer = setInterval(() => {
    const t = (Date.now() - start) / 1000;
    onMessage('A:' + (50 - 50 * Math.cos((t * 2 * Math.PI) / 6)).toFixed(1));
  }, 100);
  return {
    name: 'Demo (simulated data)',
    demo: true,
    calibrate: async () => onMessage('CAL:OK'),
    disconnect: () => clearInterval(timer),
  };
}
