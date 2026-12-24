





export function createWaterTileJob(size = 256) {
  const cv = tt.createCanvas();
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  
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
        k = 0.55 / rms; 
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

        
        let h = 0, hf = 0;
        for (const c of comps) {
          h += c.a * Math.sin(TAU * (c.fx * u + c.fy * v) + c.p);
        }
        for (const c of fine) {
          hf += c.a * Math.sin(TAU * (c.fx * u + c.fy * v) + c.p);
        }
        const hN = h / 3.6;              
        const hfN = hf / 2.85;

        
        const core = Math.max(0, Math.min(1, (hN - 0.42) / 0.34));
        const holes = Math.max(0, Math.min(1, (hfN - 0.08) / 0.42));
        const fil = core * holes;
        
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
