const WEIGHTS = 10;
const LAYER = { least: 1, most: 2, values: 3 };
const BLOCK = { weights: 1, plainOffsets: 2, means: 3, variances: 4, scales: 5, offsets: 6 };
const PARTS = { input: 1, residual: 2, policy: 3, beforePolicy: 11 };
const RESIDUAL = { first: 1, second: 2, squeeze: 3 };
const SQUEEZE = [1, 2, 3, 4];
const SMALLEST_VARIANCE = 1e-5;
const HIGHEST = 65_535;

const WIRE = { number: 0, wide: 1, bytes: 2, float: 5 };

function readFields(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fields = new Map();
  let at = 0;
  const readNumber = () => {
    let value = 0;
    let scale = 1;
    let byte;
    do {
      byte = bytes[at++];
      value += (byte & 127) * scale;
      scale *= 128;
    } while (byte & 128);
    return value;
  };
  const read = {
    [WIRE.number]: readNumber,
    [WIRE.wide]: () => void (at += 8),
    [WIRE.float]() {
      at += 4;
      return view.getFloat32(at - 4, true);
    },
    [WIRE.bytes]() {
      const length = readNumber();
      at += length;
      return bytes.subarray(at - length, at);
    },
  };
  while (at < bytes.length) {
    const key = readNumber();
    const field = key >>> 3;
    fields.set(field, [...(fields.get(field) ?? []), read[key & 7]()]);
  }
  return { one: (field) => fields.get(field)?.[0], all: (field) => fields.get(field) ?? [] };
}

function readLayer(bytes) {
  const layer = readFields(bytes);
  const [least, most, values] = [LAYER.least, LAYER.most, LAYER.values].map(layer.one);
  const view = new DataView(values.buffer, values.byteOffset, values.byteLength);
  const step = (most - least) / HIGHEST;
  return Float32Array.from({ length: values.length / 2 }, (_, i) => least + step * view.getUint16(2 * i, true));
}

function readBlock(bytes) {
  const block = readFields(bytes);
  const read = (field) => block.one(field) && readLayer(block.one(field));
  const weights = read(BLOCK.weights);
  const means = read(BLOCK.means);
  if (!means) return { weights, offsets: read(BLOCK.plainOffsets) };
  const variances = read(BLOCK.variances);
  const scales = read(BLOCK.scales).map((scale, i) => scale / Math.sqrt(variances[i] + SMALLEST_VARIANCE));
  const perOutput = weights.length / means.length;
  return {
    weights: weights.map((weight, i) => weight * scales[Math.floor(i / perOutput)]),
    offsets: read(BLOCK.offsets).map((offset, i) => offset - means[i] * scales[i]),
  };
}

function readResidual(bytes) {
  const residual = readFields(bytes);
  const squeeze = readFields(residual.one(RESIDUAL.squeeze));
  return {
    first: readBlock(residual.one(RESIDUAL.first)),
    second: readBlock(residual.one(RESIDUAL.second)),
    squeeze: SQUEEZE.map((field) => readLayer(squeeze.one(field))),
  };
}

export function readNetwork(bytes) {
  const weights = readFields(readFields(bytes).one(WEIGHTS));
  return {
    input: readBlock(weights.one(PARTS.input)),
    residuals: weights.all(PARTS.residual).map(readResidual),
    beforePolicy: readBlock(weights.one(PARTS.beforePolicy)),
    policy: readBlock(weights.one(PARTS.policy)),
  };
}
