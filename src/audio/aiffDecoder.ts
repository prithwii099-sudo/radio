export interface DecodedPcmAudio {
  sampleRate: number;
  channels: number;
  length: number;
  channelData: Float32Array[];
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

/**
 * Decodes an 80-bit IEEE 754 big-endian extended float (used in AIFF COMM sampleRate).
 */
export function decodeIeee80Extended(view: DataView, offset: number): number {
  const exponSign = view.getUint16(offset, false);
  const sign = (exponSign & 0x8000) !== 0 ? -1 : 1;
  const expon = exponSign & 0x7fff;
  const hiMant = view.getUint32(offset + 2, false);
  const loMant = view.getUint32(offset + 6, false);

  if (expon === 0 && hiMant === 0 && loMant === 0) return 0;
  if (expon === 0x7fff) return Number.NaN;

  const exp = expon - 16383;
  const mantissa = hiMant * Math.pow(2, exp - 31) + loMant * Math.pow(2, exp - 63);
  return sign * mantissa;
}

/**
 * Pure TypeScript decoder for uncompressed AIFF / AIFC (PCM big-endian or little-endian)
 * so browsers without native AIFF decoding (such as Chromium and Firefox) can load .aiff assets.
 */
export function parseAiffPcm(arrayBuffer: ArrayBuffer): DecodedPcmAudio {
  if (arrayBuffer.byteLength < 12) {
    throw new Error('Invalid AIFF buffer: too short');
  }

  const view = new DataView(arrayBuffer);
  const formId = readAscii(view, 0, 4);
  const formType = readAscii(view, 8, 4);
  if (formId !== 'FORM' || (formType !== 'AIFF' && formType !== 'AIFC')) {
    throw new Error(`Unsupported AIFF header: ${formId}/${formType}`);
  }

  let channels = 0;
  let numFrames = 0;
  let sampleSize = 0;
  let sampleRate = 0;
  let compression = 'NONE';
  let ssndOffset = -1;
  let ssndSize = 0;

  let cursor = 12;
  while (cursor + 8 <= arrayBuffer.byteLength) {
    const chunkId = readAscii(view, cursor, 4);
    const chunkSize = view.getUint32(cursor + 4, false);
    const dataStart = cursor + 8;

    if (chunkId === 'COMM' && dataStart + 18 <= arrayBuffer.byteLength) {
      channels = view.getUint16(dataStart, false);
      numFrames = view.getUint32(dataStart + 2, false);
      sampleSize = view.getUint16(dataStart + 6, false);
      sampleRate = Math.round(decodeIeee80Extended(view, dataStart + 8));
      if (formType === 'AIFC' && chunkSize >= 22 && dataStart + 22 <= arrayBuffer.byteLength) {
        compression = readAscii(view, dataStart + 18, 4);
      }
    } else if (chunkId === 'SSND' && dataStart + 8 <= arrayBuffer.byteLength) {
      const soundOffset = view.getUint32(dataStart, false);
      ssndOffset = dataStart + 8 + soundOffset;
      ssndSize = Math.max(0, chunkSize - 8 - soundOffset);
    }

    // Chunks are padded to even byte boundaries
    cursor = dataStart + chunkSize + (chunkSize % 2);
  }

  if (channels <= 0 || numFrames <= 0 || sampleRate <= 0 || ssndOffset < 0) {
    throw new Error('Incomplete AIFF metadata or missing SSND chunk');
  }

  if (compression !== 'NONE' && compression !== 'sowt') {
    throw new Error(`Unsupported AIFF compression: ${compression}`);
  }

  const bytesPerSample = Math.ceil(sampleSize / 8);
  const maxAvailableFrames = Math.floor(
    Math.min(ssndSize, arrayBuffer.byteLength - ssndOffset) / (channels * bytesPerSample)
  );
  const frameCount = Math.min(numFrames, maxAvailableFrames);
  const littleEndian = compression === 'sowt';

  const channelData = Array.from({ length: channels }, () => new Float32Array(frameCount));

  for (let frame = 0; frame < frameCount; frame++) {
    const framePos = ssndOffset + frame * channels * bytesPerSample;
    for (let ch = 0; ch < channels; ch++) {
      const pos = framePos + ch * bytesPerSample;
      let normalized = 0;
      if (bytesPerSample === 2) {
        normalized = view.getInt16(pos, littleEndian) / 32768;
      } else if (bytesPerSample === 3) {
        const b0 = view.getUint8(pos);
        const b1 = view.getUint8(pos + 1);
        const b2 = view.getUint8(pos + 2);
        let raw = littleEndian ? b0 | (b1 << 8) | (b2 << 16) : (b0 << 16) | (b1 << 8) | b2;
        if (raw & 0x800000) raw |= ~0xffffff;
        normalized = raw / 8388608;
      } else if (bytesPerSample === 1) {
        normalized = view.getInt8(pos) / 128;
      } else {
        throw new Error(`Unsupported AIFF bit depth: ${sampleSize}`);
      }
      channelData[ch][frame] = normalized;
    }
  }

  return {
    sampleRate,
    channels,
    length: frameCount,
    channelData,
  };
}
