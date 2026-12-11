export const SHARPNESS_BASELINE = {
  'src/adapter/claude/stage_shader.ts': 0.56,
  'src/adapter/claude/stage_shader_cover_0_5.ts': 0.91,
  'src/adapter/claude/stage_shader_cover_1.ts': 0.73,
};
export const SHARPNESS_MAY_FALL = 0.02;
export const SHADER_MUST_RUN_ON = 'runs on any GPU';

function shaderLinesOf(output) {
  const lines = {};
  const pattern = /shader (\S+): ([^;\n]+); sharpness ([0-9.]+) weak/g;
  for (const match of output.matchAll(pattern)) {
    lines[match[1].replace(/\\/g, '/')] = {
      runsOn: match[2].trim(),
      weak: Number(match[3]),
    };
  }
  return lines;
}

export function shaderProblemsOf(output) {
  const problems = [];
  const lines = shaderLinesOf(output);
  for (const [file, baseline] of Object.entries(SHARPNESS_BASELINE)) {
    const line = lines[file];
    if (line === undefined) {
      problems.push(`${file}: validate printed no shader line for it`);
      continue;
    }
    if (line.runsOn !== SHADER_MUST_RUN_ON) {
      problems.push(`${file}: "${line.runsOn}", not "${SHADER_MUST_RUN_ON}"`);
    }
    const floor = Math.round((baseline - SHARPNESS_MAY_FALL) * 100) / 100;
    if (line.weak < floor) {
      problems.push(
        `${file}: sharpness ${line.weak} weak, under its floor ${floor} ` +
          `(${baseline} less ${SHARPNESS_MAY_FALL})`,
      );
    }
  }
  for (const [file, line] of Object.entries(lines)) {
    if (!(file in SHARPNESS_BASELINE) && line.runsOn !== SHADER_MUST_RUN_ON) {
      problems.push(`${file}: "${line.runsOn}", not "${SHADER_MUST_RUN_ON}"`);
    }
  }
  return {problems, lines};
}
