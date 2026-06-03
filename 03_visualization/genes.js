const TF = window.TreeFunction;
if (!TF) {
  throw new Error('genes.js: window.TreeFunction not found. Ensure function_trees.js is loaded as a classic <script> before src/main.js.');
}

const INPUTS  = ['u', 'v', 't', 's'];
const OUTPUTS = ['r', 'g', 'b'];

const SAFE_NODES = [
  'add', 'subtract', 'multiply', 'sine', 'cosine',
  'tanh', 'abs', 'sigmoid', 'gaussian', 'triangle_wave', 'linear',
];

export function createGene(seed = 0) {
  const tf = new TF(INPUTS, OUTPUTS, false);
  tf.randomizeTrees(3 + Math.floor(Math.random() * 3), SAFE_NODES);
  tf._seed = seed;
  return tf;
}

export function mutateGene(tf, rate = 0.4) {
  for (const name of OUTPUTS) {
    tf.trees[name].mutate({
      param_mutation_rate: rate,
      param_mutation_range: 0.5,
      node_mutation_rate: rate * 0.4,
      graft_rate: 0.5,
      available_nodes: SAFE_NODES,
      gene_pool: [tf],
    });
  }
}

const VERTEX_SHADER = /* glsl */`
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  void main() {
    vUv       = uv;
    vNormal   = normalize(normalMatrix * normal);
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export { VERTEX_SHADER as vertexShaderSrc };

export function geneToFragmentShader(tf) {
  const rExpr = tf.trees.r.getRawGLSL();
  const gExpr = tf.trees.g.getRawGLSL();
  const bExpr = tf.trees.b.getRawGLSL();
  return /* glsl */`
    precision highp float;
    uniform float uTime;
    uniform float uSeed;
    uniform float uOpacity;
    uniform float uResonance;
    uniform sampler2D uCellTex;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vLocalPos;

    void main() {
      float u = vUv.x * 2.0 - 1.0;
      float v = vUv.y * 2.0 - 1.0;
      float t = uTime * 0.3;
      float s = uSeed;

      float r = ${rExpr};
      float g = ${gExpr};
      float b = ${bExpr};
      vec3 col = vec3(r, g, b);
      col = 0.5 + 0.5 * sin(col * 3.14159);

      vec4 cell = texture2D(uCellTex, vUv);
      col = mix(col, vec3(1.0, 0.95, 0.8), cell.a * 0.7);

      vec3 L = normalize(vec3(0.55, 0.85, 0.7));
      float diff = 0.55 + 0.45 * max(0.0, dot(normalize(vNormal), L));
      col *= diff;

      col += uResonance * vec3(0.05, 0.15, 0.25);

      col = pow(clamp(col, 0.0, 1.0), vec3(0.9));
      gl_FragColor = vec4(col, uOpacity);
    }
  `;
}
