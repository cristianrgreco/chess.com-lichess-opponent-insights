const SIZE = 8;
const SQUARES = SIZE * SIZE;
const EDGED = SIZE + 2;
const KERNEL = 9;

function addEdges(planes) {
  const count = planes.length / SQUARES;
  const edged = new Float32Array(count * EDGED * EDGED);
  for (let plane = 0; plane < count; plane++) {
    for (let row = 0; row < SIZE; row++) {
      const from = plane * SQUARES + row * SIZE;
      edged.set(planes.subarray(from, from + SIZE), plane * EDGED * EDGED + (row + 1) * EDGED + 1);
    }
  }
  return edged;
}

function convolve(planes, { weights, offsets }) {
  const inputs = planes.length / SQUARES;
  const edged = addEdges(planes);
  const result = new Float32Array(offsets.length * SQUARES);
  for (let output = 0; output < offsets.length; output++) {
    const start = output * SQUARES;
    result.fill(offsets[output], start, start + SQUARES);
    for (let input = 0; input < inputs; input++) {
      const at = (output * inputs + input) * KERNEL;
      const [a, b, c, d, e, f, g, h, i] = weights.subarray(at, at + KERNEL);
      const plane = input * EDGED * EDGED;
      for (let row = 0; row < SIZE; row++) {
        for (let column = 0; column < SIZE; column++) {
          const under = plane + row * EDGED + column;
          const middle = under + EDGED;
          const above = middle + EDGED;
          result[start + row * SIZE + column] +=
            a * edged[under] +
            b * edged[under + 1] +
            c * edged[under + 2] +
            d * edged[middle] +
            e * edged[middle + 1] +
            f * edged[middle + 2] +
            g * edged[above] +
            h * edged[above + 1] +
            i * edged[above + 2];
        }
      }
    }
  }
  return result;
}

const rectify = (values) => values.map((value) => Math.max(0, value));

function connect(values, weights, offsets) {
  return offsets.map((offset, output) =>
    values.reduce((sum, value, input) => sum + value * weights[output * values.length + input], offset),
  );
}

function squeeze(planes, [firstWeights, firstOffsets, secondWeights, secondOffsets]) {
  const count = planes.length / SQUARES;
  const averages = Float32Array.from({ length: count }, (_, plane) => {
    const from = plane * SQUARES;
    return planes.subarray(from, from + SQUARES).reduce((sum, value) => sum + value, 0) / SQUARES;
  });
  const answers = connect(rectify(connect(averages, firstWeights, firstOffsets)), secondWeights, secondOffsets);
  return planes.map((value, i) => {
    const plane = Math.floor(i / SQUARES);
    return value / (1 + Math.exp(-answers[plane])) + answers[count + plane];
  });
}

export function runNetwork({ input, residuals, beforePolicy, policy }, planes) {
  let values = rectify(convolve(planes, input));
  for (const residual of residuals) {
    const first = rectify(convolve(values, residual.first));
    const second = squeeze(convolve(first, residual.second), residual.squeeze);
    values = values.map((value, i) => Math.max(0, value + second[i]));
  }
  return convolve(rectify(convolve(values, beforePolicy)), policy);
}
