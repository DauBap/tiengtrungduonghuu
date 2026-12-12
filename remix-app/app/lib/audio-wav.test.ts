import assert from "node:assert/strict";
import test from "node:test";
import { encodeMonoPcm16Wav } from "./audio-wav";

test("encodes mono PCM samples with a valid WAV header", () => {
  const wav = encodeMonoPcm16Wav(new Float32Array([-1, 0, 1]), 16_000);
  const view = new DataView(wav);

  assert.equal(wav.byteLength, 50);
  assert.equal(String.fromCharCode(...new Uint8Array(wav, 0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...new Uint8Array(wav, 8, 4)), "WAVE");
  assert.equal(view.getUint32(24, true), 16_000);
  assert.equal(view.getUint32(40, true), 6);
  assert.equal(view.getInt16(44, true), -32_768);
  assert.equal(view.getInt16(46, true), 0);
  assert.equal(view.getInt16(48, true), 32_767);
});

test("rejects an invalid sample rate", () => {
  assert.throws(() => encodeMonoPcm16Wav(new Float32Array(), 0), RangeError);
});
