export function makeBitcrushCurve(percent: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const p = Math.max(0, Math.min(100, percent));
  const bits = 8 - (p / 100) * 5; // 8-bit clean -> 3-bit crunchy
  const steps = Math.max(4, Math.round(Math.pow(2, bits - 1)));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.round(x * steps) / steps;
  }
  return curve;
}

export function makeDriveCurve(driveAmount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + Math.max(0, Math.min(0.7, driveAmount)) * 4;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}
