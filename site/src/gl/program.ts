/** 着色器交给后台线程编，不占主线程，编好了把各个变量的位置交给 done。画布没了就不等了，还回来的时候会重新编 */
export function build<N extends string>(gl: WebGL2RenderingContext, vertex: string, fragment: string, names: readonly N[], done: (at: Record<N, WebGLUniformLocation | null>) => void): void {
  const program = gl.createProgram(), slow = gl.getExtension("KHR_parallel_shader_compile");
  const parts = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); return s; });
  gl.linkProgram(program);
  const wait = () => {
    if (!gl.isProgram(program)) return;
    if (slow && !gl.getProgramParameter(program, slow.COMPLETION_STATUS_KHR)) { requestAnimationFrame(wait); return; }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`着色器没编过：${gl.getProgramInfoLog(program)}\n${parts.map((s) => gl.getShaderInfoLog(s)).join("\n")}`);
    gl.useProgram(program); done(Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<N, WebGLUniformLocation | null>);
  };
  requestAnimationFrame(wait);
}

/** 一个盖住整块画布的三角形，剩下的都由片元着色器画 */
export function cover(gl: WebGL2RenderingContext): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Int8Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.BYTE, false, 0, 0);
}
