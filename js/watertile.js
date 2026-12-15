// 水面法线/泡沫贴图（参考 three.js 海洋实现的 uNormal0/1/2 + uFoam 三档采样）
// 一次性烘焙 256×256 可平铺贴图：
//   R,G = 坡度 slope.xz（编码 -1..1 → 0..1）
//   B   = 泡沫丝状结构（filaments）
//   A   = breaking（浪峰破碎遮罩）
// 单张纹理承载全部信息，shader 每次 draw 只用一个纹理单元
export function createWaterTileJob(size = 256) {
  const cv = tt.createCanvas();
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // 可平铺峰谱：整数波矢保证 256 周期无缝
  const comps = [
    { fx: 1, fy: 2, a: 1.00, p: 0.0 },
    { fx: -2, fy: 1, a: 0.72, p: 1.7 },
    { fx: 2, fy: 2, a: 0.55, p: 3.1 },
    { fx: 3, fy: -1, a: 0.42, p: 4.4 },
    { fx: -3, fy: 3, a: 0.33, p: 2.2 },
    { fx: 4, fy: 2, a: 0.26, p: 5.6 },
    { fx: -5, fy: 2, a: 0.20, p: 0.9 },
    { fx: 5, fy: 5, a: 0.15, p: 3.7 },
  ];
  // 细碎丝状（高频，模拟泡沫气泡壁）
  const fine = [
    { fx: 7, fy: 5, a: 1.0, p: 2.3 },
    { fx: -9, fy: 6, a: 0.8, p: 4.9 },
    { fx: 11, fy: -7, a: 0.6, p: 1.1 },
    { fx: -13, fy: 9, a: 0.45, p: 5.2 },
  ];

  const TAU = Math.PI * 2;
  const slopes = new Float32Array(size * size * 2);
  let sum2 = 0;
  let pass = 1;
  let py = 0;
  let k = 1;
  let done = false;
  const totalRows = size * 2;

  const step = (rows) => {
    if (done) return;
    const end = Math.min(size, py + Math.max(1, rows | 0));
    if (pass === 1) {
      // 第一遍：求坡度并统计 RMS，用于归一化
      for (let y = py; y < end; y++) {
        const v = y / size;
        for (let px = 0; px < size; px++) {
          const u = px / size;
          let dx = 0, dy = 0;
          for (const c of comps) {
            const ph = TAU * (c.fx * u + c.fy * v) + c.p;
            const co = Math.cos(ph) * c.a;
            dx += co * TAU * c.fx;
            dy += co * TAU * c.fy;
          }
          const i = (y * size + px) * 2;
          slopes[i] = dx;
          slopes[i + 1] = dy;
          sum2 += dx * dx + dy * dy;
        }
      }
      py = end;
      if (py >= size) {
        const rms = Math.sqrt(sum2 / (size * size * 2)) || 1;
        k = 0.55 / rms; // 目标坡度 RMS ≈ 0.55（接近真实水面斜率）
        pass = 2;
        py = 0;
      }
      return;
    }
    for (let y = py; y < end; y++) {
      const v = y / size;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        const si = (y * size + px) * 2;
        const sx = slopes[si] * k;
        const sy = slopes[si + 1] * k;

        // 高度场（用于浪峰破碎遮罩）
        let h = 0, hf = 0;
        for (const c of comps) {
          h += c.a * Math.sin(TAU * (c.fx * u + c.fy * v) + c.p);
        }
        for (const c of fine) {
          hf += c.a * Math.sin(TAU * (c.fx * u + c.fy * v) + c.p);
        }
        const hN = h / 3.6;              // 归一化到约 -1..1
        const hfN = hf / 2.85;

        // 泡沫：两个独立场相乘 → 成"团块"；单场阈值只会得到连成线的等高线
        const core = Math.max(0, Math.min(1, (hN - 0.42) / 0.34));
        const holes = Math.max(0, Math.min(1, (hfN - 0.08) / 0.42));
        const fil = core * holes;
        // breaking：粗浪峰
        const brk = Math.max(0, Math.min(1, (hN - 0.34) / 0.45));

        const i = (y * size + px) * 4;
        data[i] = Math.round((sx * 0.5 + 0.5) * 255);
        data[i + 1] = Math.round((sy * 0.5 + 0.5) * 255);
        data[i + 2] = Math.round(fil * 255);
        data[i + 3] = Math.round(brk * 255);
      }
    }
    py = end;
    if (py >= size) done = true;
  };

  return {
    size,
    totalRows,
    get progress() {
      const rowsDone = pass === 1 ? py : size + py;
      return Math.min(1, rowsDone / totalRows);
    },
    get done() { return done; },
    step,
    result() {
      ctx.putImageData(img, 0, 0);
      return cv;
    },
  };
}

export function buildWaterTile(size = 256) {
  const job = createWaterTileJob(size);
  while (!job.done) job.step(1 << 30);
  return job.result();
}
