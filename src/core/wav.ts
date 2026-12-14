/**
 * Encodes mono Float32 PCM to RIFF WAV with DC-offset removal and -1 dB peak normalization.
 */
export function encodeWav(float32: Float32Array, sampleRate: number, bitDepth: 8 | 16 = 16): Uint8Array {
  let mean = 0;
  for (let i = 0; i < float32.length; i++) mean += float32[i];
  mean /= Math.max(1, float32.length);

  let peak = 0;
  const clean = new Float32Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const v = float32[i] - mean;
    clean[i] = v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }

  // -1 dBFS target peak (10^(-1/20) ~= 0.891)
  const norm = peak > 0.0001 ? 0.891 / peak : 1;

  const bytesPerSample = bitDepth === 8 ? 1 : 2;
  const dataLen = clean.length * bytesPerSample;
  const ab = new ArrayBuffer(44 + dataLen);
  const view = new DataView(ab);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLen, true);

  let off = 44;
  for (let i = 0; i < clean.length; i++) {
    const s = Math.max(-1, Math.min(1, clean[i] * norm));
    if (bitDepth === 8) {
      view.setUint8(off++, Math.round((s * 0.5 + 0.5) * 255));
    } else {
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Uint8Array(ab);
}
