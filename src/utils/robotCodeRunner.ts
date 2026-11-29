/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RobotLiveSensorSnapshot {
  minFront: number;
  minLeft: number;
  minRight: number;
  lineError: number;
  lineDetected: boolean;
  posX: number;
  posZ: number;
  headingDeg: number;
  elevationY: number;
  activeTrackId: string;
}

export interface RobotScriptRuntimeCallbacks {
  setMotors: (leftNorm: number, rightNorm: number) => void;
  stop: () => void;
  setHeadlights: (on: boolean) => void;
  getSensors: () => RobotLiveSensorSnapshot;
  onLog: (msg: string, level?: 'info' | 'warn' | 'error' | 'cmd') => void;
  onActiveLine?: (lineNumber: number | null) => void;
}

export type RobotCodeBlockType =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'motors'
  | 'sleep'
  | 'stop'
  | 'headlights'
  | 'repeat'
  | 'if_obstacle'
  | 'print';

export interface RobotCodeBlock {
  id: string;
  type: RobotCodeBlockType;
  speed?: number;
  leftSpeed?: number;
  rightSpeed?: number;
  duration?: number;
  count?: number;
  threshold?: number;
  turnDir?: 'left' | 'right';
  headlightsOn?: boolean;
  message?: string;
}

export interface RobotCodePreset {
  id: string;
  titleVi: string;
  tag: string;
  descriptionVi: string;
  code: string;
  blocks?: RobotCodeBlock[];
}

export const DEFAULT_CODE_BLOCKS: RobotCodeBlock[] = [
  { id: 'b1', type: 'headlights', headlightsOn: true },
  { id: 'b2', type: 'forward', speed: 0.65, duration: 1.5 },
  { id: 'b3', type: 'right', speed: 0.55, duration: 0.85 },
  { id: 'b4', type: 'forward', speed: 0.65, duration: 1.5 },
  { id: 'b5', type: 'if_obstacle', threshold: 1.4, turnDir: 'left' },
  { id: 'b6', type: 'print', message: 'Hoàn thành lộ trình JetBot!' },
  { id: 'b7', type: 'stop' },
];

export const ROBOT_CODE_PRESETS: RobotCodePreset[] = [
  {
    id: 'square_cmu',
    titleVi: 'Đi Hình Vuông CMU',
    tag: 'CƠ BẢN',
    descriptionVi: 'Dùng vòng lặp for để lái JetBot chạy đúng 4 cạnh hình vuông và tự dừng.',
    code: `# Bài tập 1: Lập trình JetBot chạy hình vuông 4 cạnh
from jetbot import Robot
import time

robot = Robot()
robot.set_headlights(True)

for i in range(4):
    print(f"Đang chạy cạnh số {i + 1}/4")
    robot.forward(0.65)
    time.sleep(1.5)
    robot.right(0.55)
    time.sleep(0.85)

robot.stop()
print("Hoàn thành hình vuông CMU!")
`,
    blocks: [
      { id: 'sq1', type: 'headlights', headlightsOn: true },
      { id: 'sq2', type: 'repeat', count: 4 },
      { id: 'sq3', type: 'forward', speed: 0.65, duration: 1.5 },
      { id: 'sq4', type: 'right', speed: 0.55, duration: 0.85 },
      { id: 'sq5', type: 'stop' },
    ],
  },
  {
    id: 'lidar_avoid',
    titleVi: 'Tự Né Vật Cản LiDAR',
    tag: 'CẢM BIẾN 360°',
    descriptionVi: 'Đọc cảm biến LiDAR trước/trái/phải theo thời gian thực để tự tránh mọi chướng ngại vật.',
    code: `# Bài tập 2: Tự tránh vật cản thông minh bằng LiDAR 360°
from jetbot import Robot
import time

robot = Robot()
robot.set_headlights(True)
print("Khởi động bộ điều hướng LiDAR...")

while True:
    front = lidar.min_front()
    left_d = lidar.min_left()
    right_d = lidar.min_right()

    if front < 1.15:
        print(f"Nguy hiểm phía trước ({round(front, 2)}m) -> Lùi & xoay")
        robot.backward(0.45)
        time.sleep(0.35)
        if left_d >= right_d:
            robot.left(0.6)
        else:
            robot.right(0.6)
        time.sleep(0.5)
    elif front < 2.2:
        if left_d >= right_d:
            robot.set_motors(0.25, 0.72)
        else:
            robot.set_motors(0.72, 0.25)
    else:
        robot.forward(0.7)

    time.sleep(0.08)
`,
  },
  {
    id: 'line_pid',
    titleVi: 'Dò Vạch PID Tự Chế',
    tag: 'THỊ GIÁC AI',
    descriptionVi: 'Đọc sai số tâm vạch robot.line_error() và điều khiển tốc độ 2 bánh vi sai mượt mà.',
    code: `# Bài tập 3: Thuật toán bám vạch PD bằng camera Sony 8MP
from jetbot import Robot
import time

robot = Robot()
base_speed = 0.55
kp = 0.42

print("Bắt đầu bám vạch đường...")
while True:
    front = lidar.min_front()
    if front < 1.0:
        robot.stop()
        print("Phát hiện vật cản trên vạch -> Tạm dừng an toàn")
        time.sleep(0.2)
    else:
        err = robot.line_error()
        # err > 0: vạch lệch phải -> giảm tốc bánh phải để bám theo
        left_spd = base_speed + err * kp
        right_spd = base_speed - err * kp
        robot.set_motors(left_spd, right_spd)
        time.sleep(0.06)
`,
  },
  {
    id: 'figure_eight',
    titleVi: 'Lái Hình Số 8 (Vi Sai)',
    tag: 'VI SAI 2 BÁNH',
    descriptionVi: 'Thử nghiệm set_motors(left, right) tạo 2 vòng cung trái-phải liên hoàn.',
    code: `# Bài tập 4: Quỹ đạo số 8 bằng điều khiển tốc độ 2 bánh độc lập
from jetbot import Robot
import time

robot = Robot()
robot.set_headlights(True)

for lap in range(2):
    print(f"Vòng số 8 lần {lap + 1}: Cua phải")
    robot.set_motors(0.78, 0.34)
    time.sleep(2.8)

    print(f"Vòng số 8 lần {lap + 1}: Cua trái")
    robot.set_motors(0.34, 0.78)
    time.sleep(2.8)

robot.stop()
print("Hoàn tất quỹ đạo số 8!")
`,
  },
  {
    id: 'explorer_5d',
    titleVi: 'Thám Hiểm Địa Hình 5D',
    tag: 'ĐA BẢN ĐỒ',
    descriptionVi: 'Tuần tra ghi nhật ký tọa độ (X, Z) & độ cao địa hình trên Mặt Trăng / Đáy Biển / Thảo Nguyên.',
    code: `# Bài tập 5: Tuần tra & ghi nhật ký địa hình 5D
from jetbot import Robot
import time

robot = Robot()
robot.set_headlights(True)

for step in range(1, 6):
    dist = lidar.min_front()
    x = robot.pos_x()
    z = robot.pos_z()
    elev = robot.elevation()
    print(f"Bước {step}: X={round(x,1)}m, Z={round(z,1)}m, Cao={round(elev,2)}m, LiDAR={round(dist,2)}m")
    if dist < 1.8:
        robot.left(0.6)
        time.sleep(0.65)
    else:
        robot.forward(0.75)
        time.sleep(1.1)

robot.stop()
print("Đã hoàn tất khảo sát địa hình!")
`,
  },
];

export function blocksToPythonCode(blocks: RobotCodeBlock[]): string {
  const lines: string[] = [
    '# Mã Python tự động sinh từ Khối Lệnh Trực Quan',
    'from jetbot import Robot',
    'import time',
    '',
    'robot = Robot()',
  ];

  let loopCountPending: number | null = null;
  let indent = '';

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'repeat') {
      const cnt = Math.max(1, Math.min(20, Math.round(b.count ?? 4)));
      lines.push(`for i in range(${cnt}):`);
      indent = '    ';
      loopCountPending = cnt;
      continue;
    }

    if (b.type === 'stop' && loopCountPending !== null) {
      indent = '';
      loopCountPending = null;
    }

    switch (b.type) {
      case 'forward':
        lines.push(`${indent}robot.forward(${(b.speed ?? 0.6).toFixed(2)})`);
        lines.push(`${indent}time.sleep(${(b.duration ?? 1.0).toFixed(2)})`);
        break;
      case 'backward':
        lines.push(`${indent}robot.backward(${(b.speed ?? 0.5).toFixed(2)})`);
        lines.push(`${indent}time.sleep(${(b.duration ?? 1.0).toFixed(2)})`);
        break;
      case 'left':
        lines.push(`${indent}robot.left(${(b.speed ?? 0.55).toFixed(2)})`);
        lines.push(`${indent}time.sleep(${(b.duration ?? 0.8).toFixed(2)})`);
        break;
      case 'right':
        lines.push(`${indent}robot.right(${(b.speed ?? 0.55).toFixed(2)})`);
        lines.push(`${indent}time.sleep(${(b.duration ?? 0.8).toFixed(2)})`);
        break;
      case 'motors':
        lines.push(
          `${indent}robot.set_motors(${(b.leftSpeed ?? 0.6).toFixed(2)}, ${(b.rightSpeed ?? 0.6).toFixed(2)})`
        );
        lines.push(`${indent}time.sleep(${(b.duration ?? 1.0).toFixed(2)})`);
        break;
      case 'sleep':
        lines.push(`${indent}time.sleep(${(b.duration ?? 1.0).toFixed(2)})`);
        break;
      case 'stop':
        lines.push(`${indent}robot.stop()`);
        break;
      case 'headlights':
        lines.push(`${indent}robot.set_headlights(${b.headlightsOn ? 'True' : 'False'})`);
        break;
      case 'if_obstacle': {
        const thresh = (b.threshold ?? 1.3).toFixed(2);
        const dir = b.turnDir === 'right' ? 'right' : 'left';
        lines.push(`${indent}if lidar.min_front() < ${thresh}:`);
        lines.push(`${indent}    print("Phát hiện vật cản -> Né hướng ${dir === 'left' ? 'trái' : 'phải'}")`);
        lines.push(`${indent}    robot.${dir}(0.60)`);
        lines.push(`${indent}    time.sleep(0.75)`);
        break;
      }
      case 'print': {
        const msg = (b.message ?? 'JetBot OK').replace(/"/g, '\\"');
        lines.push(`${indent}print("${msg}")`);
        break;
      }
    }
  }

  if (!blocks.some((b) => b.type === 'stop')) {
    lines.push('robot.stop()');
  }

  return lines.join('\n');
}

// ============================================================================
// Sandboxed Python-Subset AST Parser & Safe Expression Evaluator (No eval!)
// ============================================================================

export type ParsedStatement =
  | { kind: 'assign'; varName: string; expr: string; line: number }
  | { kind: 'call'; callee: string; argsExprs: string[]; line: number }
  | {
      kind: 'for_range';
      varName: string;
      argsExprs: string[];
      body: ParsedStatement[];
      line: number;
    }
  | { kind: 'while'; condExpr: string; body: ParsedStatement[]; line: number }
  | {
      kind: 'if';
      branches: Array<{ condExpr: string | null; body: ParsedStatement[]; line: number }>;
      line: number;
    }
  | { kind: 'break'; line: number }
  | { kind: 'continue'; line: number }
  | { kind: 'pass'; line: number };

interface RawLine {
  lineNumber: number;
  indent: number;
  text: string;
}

function stripInlineComment(line: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '#') return line.slice(0, i);
    }
  }
  return line;
}

function splitTopLevelArgs(argsStr: string): string[] {
  const trimmed = argsStr.trim();
  if (!trimmed) return [];
  const res: string[] = [];
  let depth = 0;
  let quote: '"' | "'" | null = null;
  let start = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth--;
      else if (ch === ',' && depth === 0) {
        res.push(trimmed.slice(start, i).trim());
        start = i + 1;
      }
    }
  }
  res.push(trimmed.slice(start).trim());
  return res;
}

function findTopLevelAssignIndex(text: string): number {
  let depth = 0;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === '=' && depth === 0) {
        const prev = text[i - 1];
        const next = text[i + 1];
        if (prev !== '!' && prev !== '<' && prev !== '>' && prev !== '=' && next !== '=') {
          return i;
        }
      }
    }
  }
  return -1;
}

function parseBlock(rawLines: RawLine[], startIndex: number, minIndent: number): { stmts: ParsedStatement[]; nextIndex: number } {
  const stmts: ParsedStatement[] = [];
  let idx = startIndex;

  while (idx < rawLines.length) {
    const cur = rawLines[idx];
    if (cur.indent < minIndent) break;
    if (cur.indent > minIndent && stmts.length === 0) {
      throw new Error(`Dòng ${cur.lineNumber}: Thụt lề (indentation) không hợp lệ.`);
    }
    if (cur.indent > minIndent) {
      throw new Error(`Dòng ${cur.lineNumber}: Dư khoảng trắng thụt lề.`);
    }

    const txt = cur.text;

    // Skip standard boilerplate imports / Robot() instantiation harmlessly
    if (
      txt.startsWith('import ') ||
      txt.startsWith('from ') ||
      /^robot\s*=\s*Robot\(\s*\)$/.test(txt)
    ) {
      idx++;
      continue;
    }

    if (txt === 'break') {
      stmts.push({ kind: 'break', line: cur.lineNumber });
      idx++;
      continue;
    }
    if (txt === 'continue') {
      stmts.push({ kind: 'continue', line: cur.lineNumber });
      idx++;
      continue;
    }
    if (txt === 'pass') {
      stmts.push({ kind: 'pass', line: cur.lineNumber });
      idx++;
      continue;
    }

    // for <var> in range(...):
    const forMatch = txt.match(/^for\s+([A-Za-z_]\w*)\s+in\s+range\((.+)\)\s*:$/);
    if (forMatch) {
      const varName = forMatch[1];
      const argsExprs = splitTopLevelArgs(forMatch[2]);
      if (argsExprs.length < 1 || argsExprs.length > 3) {
        throw new Error(`Dòng ${cur.lineNumber}: range(...) cần 1 đến 3 tham số.`);
      }
      idx++;
      if (idx >= rawLines.length || rawLines[idx].indent <= cur.indent) {
        throw new Error(`Dòng ${cur.lineNumber}: Thiếu thân vòng lặp được thụt lề sau câu lệnh for.`);
      }
      const bodyRes = parseBlock(rawLines, idx, rawLines[idx].indent);
      stmts.push({
        kind: 'for_range',
        varName,
        argsExprs,
        body: bodyRes.stmts,
        line: cur.lineNumber,
      });
      idx = bodyRes.nextIndex;
      continue;
    }

    // while <cond>:
    const whileMatch = txt.match(/^while\s+(.+)\s*:$/);
    if (whileMatch) {
      idx++;
      if (idx >= rawLines.length || rawLines[idx].indent <= cur.indent) {
        throw new Error(`Dòng ${cur.lineNumber}: Thiếu thân vòng lặp được thụt lề sau while.`);
      }
      const bodyRes = parseBlock(rawLines, idx, rawLines[idx].indent);
      stmts.push({
        kind: 'while',
        condExpr: whileMatch[1].trim(),
        body: bodyRes.stmts,
        line: cur.lineNumber,
      });
      idx = bodyRes.nextIndex;
      continue;
    }

    // if <cond>: (with optional elif / else)
    const ifMatch = txt.match(/^if\s+(.+)\s*:$/);
    if (ifMatch) {
      const branches: Array<{ condExpr: string | null; body: ParsedStatement[]; line: number }> = [];
      const ifLine = cur.lineNumber;
      idx++;
      if (idx >= rawLines.length || rawLines[idx].indent <= cur.indent) {
        throw new Error(`Dòng ${ifLine}: Thiếu khối lệnh thụt lề bên trong if.`);
      }
      const firstBody = parseBlock(rawLines, idx, rawLines[idx].indent);
      branches.push({ condExpr: ifMatch[1].trim(), body: firstBody.stmts, line: ifLine });
      idx = firstBody.nextIndex;

      while (idx < rawLines.length && rawLines[idx].indent === cur.indent) {
        const branchLine = rawLines[idx];
        const elifMatch = branchLine.text.match(/^elif\s+(.+)\s*:$/);
        if (elifMatch) {
          idx++;
          if (idx >= rawLines.length || rawLines[idx].indent <= cur.indent) {
            throw new Error(`Dòng ${branchLine.lineNumber}: Thiếu khối lệnh thụt lề sau elif.`);
          }
          const bRes = parseBlock(rawLines, idx, rawLines[idx].indent);
          branches.push({ condExpr: elifMatch[1].trim(), body: bRes.stmts, line: branchLine.lineNumber });
          idx = bRes.nextIndex;
          continue;
        }
        if (/^else\s*:$/.test(branchLine.text)) {
          idx++;
          if (idx >= rawLines.length || rawLines[idx].indent <= cur.indent) {
            throw new Error(`Dòng ${branchLine.lineNumber}: Thiếu khối lệnh thụt lề sau else.`);
          }
          const bRes = parseBlock(rawLines, idx, rawLines[idx].indent);
          branches.push({ condExpr: null, body: bRes.stmts, line: branchLine.lineNumber });
          idx = bRes.nextIndex;
          break;
        }
        break;
      }

      stmts.push({ kind: 'if', branches, line: ifLine });
      continue;
    }

    if (txt.startsWith('elif ') || txt.startsWith('else:')) {
      throw new Error(`Dòng ${cur.lineNumber}: Lệnh '${txt.split(/\s|:/)[0]}' không có lệnh 'if' tương ứng phía trên.`);
    }

    // Function / method call: e.g. robot.forward(0.6) or print("...")
    const callMatch = txt.match(/^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?)\s*\((.*)\)$/);
    if (callMatch && findTopLevelAssignIndex(txt) === -1) {
      const callee = callMatch[1];
      const ALLOWED_CALLEES = new Set([
        'print',
        'robot.forward',
        'robot.backward',
        'robot.left',
        'robot.right',
        'robot.set_motors',
        'robot.stop',
        'robot.set_headlights',
        'time.sleep',
        'sleep',
      ]);
      if (!ALLOWED_CALLEES.has(callee)) {
        throw new Error(`Dòng ${cur.lineNumber}: Lệnh '${callee}(...)' không tồn tại trên JetBot.`);
      }
      stmts.push({
        kind: 'call',
        callee,
        argsExprs: splitTopLevelArgs(callMatch[2]),
        line: cur.lineNumber,
      });
      idx++;
      continue;
    }

    // Assignment: var = expr
    const eqIdx = findTopLevelAssignIndex(txt);
    if (eqIdx > 0) {
      const lhs = txt.slice(0, eqIdx).trim();
      const rhs = txt.slice(eqIdx + 1).trim();
      if (!/^[A-Za-z_]\w*$/.test(lhs)) {
        throw new Error(`Dòng ${cur.lineNumber}: Tên biến '${lhs}' không hợp lệ.`);
      }
      if (!rhs) {
        throw new Error(`Dòng ${cur.lineNumber}: Thiếu giá trị vế phải của phép gán '${lhs} = ...'.`);
      }
      stmts.push({ kind: 'assign', varName: lhs, expr: rhs, line: cur.lineNumber });
      idx++;
      continue;
    }

    throw new Error(`Dòng ${cur.lineNumber}: Cú pháp không được hỗ trợ: "${txt}"`);
  }

  return { stmts, nextIndex: idx };
}

export function parseRobotProgram(sourceCode: string): ParsedStatement[] {
  const lines = sourceCode.replace(/\r\n/g, '\n').split('\n');
  const rawLines: RawLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const cleaned = stripInlineComment(lines[i]);
    const trimmed = cleaned.trim();
    if (!trimmed) continue;
    const indentMatch = cleaned.match(/^(\s*)/);
    const indentStr = indentMatch ? indentMatch[1].replace(/\t/g, '    ') : '';
    rawLines.push({
      lineNumber: i + 1,
      indent: indentStr.length,
      text: trimmed,
    });
  }

  if (rawLines.length === 0) return [];
  const res = parseBlock(rawLines, 0, rawLines[0].indent);
  if (res.nextIndex < rawLines.length) {
    const leftover = rawLines[res.nextIndex];
    throw new Error(`Dòng ${leftover.lineNumber}: Lỗi thụt lề không khớp.`);
  }
  return res.stmts;
}

// ============================================================================
// Safe Tokenized Recursive-Descent Expression Evaluator
// ============================================================================

type PyVal = number | string | boolean;

type TokType = 'num' | 'str' | 'fstr' | 'id' | 'op' | 'lparen' | 'rparen' | 'comma';
interface Token {
  type: TokType;
  value: string;
}

function tokenizeExpr(expr: string, line: number): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // f-string: f"..." or f'...'
    if ((ch === 'f' || ch === 'F') && (expr[i + 1] === '"' || expr[i + 1] === "'")) {
      const q = expr[i + 1];
      i += 2;
      let strVal = '';
      while (i < expr.length && expr[i] !== q) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          strVal += expr[i + 1];
          i += 2;
        } else {
          strVal += expr[i++];
        }
      }
      if (expr[i] !== q) throw new Error(`Dòng ${line}: Chuỗi f-string chưa đóng ngoặc kép.`);
      i++;
      tokens.push({ type: 'fstr', value: strVal });
      continue;
    }
    // normal string
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      let strVal = '';
      while (i < expr.length && expr[i] !== q) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          strVal += expr[i + 1];
          i += 2;
        } else {
          strVal += expr[i++];
        }
      }
      if (expr[i] !== q) throw new Error(`Dòng ${line}: Chuỗi ký tự chưa đóng ngoặc kép.`);
      i++;
      tokens.push({ type: 'str', value: strVal });
      continue;
    }
    // number
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      tokens.push({ type: 'num', value: numStr });
      continue;
    }
    // identifier (including dotted like lidar.min_front)
    if (/[A-Za-z_]/.test(ch)) {
      let idStr = '';
      while (i < expr.length && /[A-Za-z0-9_.]/.test(expr[i])) {
        idStr += expr[i++];
      }
      if (idStr === 'and' || idStr === 'or' || idStr === 'not') {
        tokens.push({ type: 'op', value: idStr });
      } else {
        tokens.push({ type: 'id', value: idStr });
      }
      continue;
    }
    // two-char ops
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/%<>'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i++;
      continue;
    }
    throw new Error(`Dòng ${line}: Ký tự không hợp lệ '${ch}' trong biểu thức.`);
  }
  return tokens;
}

function isTruthy(val: PyVal): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0 && !Number.isNaN(val);
  return val.length > 0;
}

function formatPyVal(val: PyVal): string {
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  return String(val);
}

export function evaluateExpr(
  expr: string,
  env: Record<string, PyVal>,
  sensors: RobotLiveSensorSnapshot,
  line: number
): PyVal {
  const tokens = tokenizeExpr(expr, line);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const callBuiltin = (fnName: string, args: PyVal[]): PyVal => {
    switch (fnName) {
      case 'lidar.min_front':
      case 'robot.get_distance':
        return sensors.minFront;
      case 'lidar.min_left':
        return sensors.minLeft;
      case 'lidar.min_right':
        return sensors.minRight;
      case 'robot.line_error':
        return sensors.lineError;
      case 'robot.line_detected':
        return sensors.lineDetected;
      case 'robot.heading':
        return sensors.headingDeg;
      case 'robot.pos_x':
        return sensors.posX;
      case 'robot.pos_z':
        return sensors.posZ;
      case 'robot.elevation':
        return sensors.elevationY;
      case 'abs':
        return Math.abs(Number(args[0] ?? 0));
      case 'min':
        return Math.min(...args.map(Number));
      case 'max':
        return Math.max(...args.map(Number));
      case 'round': {
        const v = Number(args[0] ?? 0);
        const dec = Number(args[1] ?? 0);
        const p = Math.pow(10, dec);
        return Math.round(v * p) / p;
      }
      case 'sin':
      case 'math.sin':
        return Math.sin(Number(args[0] ?? 0));
      case 'cos':
      case 'math.cos':
        return Math.cos(Number(args[0] ?? 0));
      case 'int':
        return Math.trunc(Number(args[0] ?? 0));
      case 'float':
        return Number(args[0] ?? 0);
      case 'str':
        return formatPyVal(args[0] ?? '');
      default:
        throw new Error(`Dòng ${line}: Hàm '${fnName}' chưa được hỗ trợ.`);
    }
  };

  function parseOr(): PyVal {
    let left = parseAnd();
    while (peek()?.type === 'op' && peek()?.value === 'or') {
      consume();
      const right = parseAnd();
      left = isTruthy(left) || isTruthy(right);
    }
    return left;
  }

  function parseAnd(): PyVal {
    let left = parseNot();
    while (peek()?.type === 'op' && peek()?.value === 'and') {
      consume();
      const right = parseNot();
      left = isTruthy(left) && isTruthy(right);
    }
    return left;
  }

  function parseNot(): PyVal {
    if (peek()?.type === 'op' && peek()?.value === 'not') {
      consume();
      return !isTruthy(parseNot());
    }
    return parseCmp();
  }

  function parseCmp(): PyVal {
    let left = parseAdd();
    while (peek()?.type === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(peek()!.value)) {
      const op = consume().value;
      const right = parseAdd();
      if (op === '<') left = Number(left) < Number(right);
      else if (op === '<=') left = Number(left) <= Number(right);
      else if (op === '>') left = Number(left) > Number(right);
      else if (op === '>=') left = Number(left) >= Number(right);
      else if (op === '==') left = left === right;
      else if (op === '!=') left = left !== right;
    }
    return left;
  }

  function parseAdd(): PyVal {
    let left = parseMul();
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const right = parseMul();
      if (op === '+') {
        if (typeof left === 'string' || typeof right === 'string') {
          left = formatPyVal(left) + formatPyVal(right);
        } else {
          left = Number(left) + Number(right);
        }
      } else {
        left = Number(left) - Number(right);
      }
    }
    return left;
  }

  function parseMul(): PyVal {
    let left = parseUnary();
    while (peek()?.type === 'op' && ['*', '/', '%'].includes(peek()!.value)) {
      const op = consume().value;
      const right = parseUnary();
      if (op === '*') left = Number(left) * Number(right);
      else if (op === '/') {
        const d = Number(right);
        if (d === 0) throw new Error(`Dòng ${line}: Lỗi chia cho 0.`);
        left = Number(left) / d;
      } else {
        left = Number(left) % Number(right);
      }
    }
    return left;
  }

  function parseUnary(): PyVal {
    if (peek()?.type === 'op' && (peek()!.value === '-' || peek()!.value === '+')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -Number(val) : Number(val);
    }
    return parsePrimary();
  }

  function parsePrimary(): PyVal {
    const tok = peek();
    if (!tok) throw new Error(`Dòng ${line}: Biểu thức bị thiếu hoặc kết thúc đột ngột.`);

    if (tok.type === 'num') {
      consume();
      return parseFloat(tok.value);
    }
    if (tok.type === 'str') {
      consume();
      return tok.value;
    }
    if (tok.type === 'fstr') {
      consume();
      return tok.value.replace(/\{([^}]+)\}/g, (_, inner) => {
        const val = evaluateExpr(inner.trim(), env, sensors, line);
        return formatPyVal(val);
      });
    }
    if (tok.type === 'lparen') {
      consume();
      const inner = parseOr();
      if (peek()?.type !== 'rparen') throw new Error(`Dòng ${line}: Thiếu dấu đóng ngoặc ')'.`);
      consume();
      return inner;
    }
    if (tok.type === 'id') {
      consume();
      if (peek()?.type === 'lparen') {
        consume();
        const args: PyVal[] = [];
        while (peek() && peek()!.type !== 'rparen') {
          args.push(parseOr());
          if (peek()?.type === 'comma') consume();
          else break;
        }
        if (peek()?.type !== 'rparen') throw new Error(`Dòng ${line}: Thiếu ')' sau tham số hàm ${tok.value}.`);
        consume();
        return callBuiltin(tok.value, args);
      }

      if (tok.value === 'True' || tok.value === 'true') return true;
      if (tok.value === 'False' || tok.value === 'false') return false;
      if (tok.value === 'math.pi' || tok.value === 'pi') return Math.PI;
      if (Object.prototype.hasOwnProperty.call(env, tok.value)) {
        return env[tok.value];
      }
      throw new Error(`Dòng ${line}: Biến '${tok.value}' chưa được khai báo.`);
    }

    throw new Error(`Dòng ${line}: Không thể phân tích '${tok.value}'.`);
  }

  const result = parseOr();
  if (pos < tokens.length) {
    throw new Error(`Dòng ${line}: Ký tự thừa '${tokens[pos].value}' trong biểu thức.`);
  }
  return result;
}

// ============================================================================
// Async Cooperative Program Executor (Abortable & Real-Time Interactive)
// ============================================================================

const clampNorm = (v: number) => {
  // Accept either -1.0..1.0 OR -100..100 percentages transparently
  const scaled = Math.abs(v) > 1.05 ? v / 100 : v;
  return Math.max(-1, Math.min(1, scaled));
};

class LoopBreakSignal {}
class LoopContinueSignal {}
class AbortScriptSignal {}

export async function runRobotProgram(
  sourceCode: string,
  callbacks: RobotScriptRuntimeCallbacks,
  signal: AbortSignal,
  options: { sleepFn?: (ms: number, signal: AbortSignal) => Promise<void>; maxLoopOps?: number } = {}
): Promise<void> {
  const ast = parseRobotProgram(sourceCode);
  if (ast.length === 0) {
    throw new Error('Chương trình chưa có lệnh nào để chạy.');
  }

  const env: Record<string, PyVal> = {};
  let opCount = 0;
  const maxLoopOps = options.maxLoopOps ?? 25000;

  const sleepImpl =
    options.sleepFn ??
    ((ms: number, abortSig: AbortSignal) =>
      new Promise<void>((resolve) => {
        if (abortSig.aborted || ms <= 0) {
          resolve();
          return;
        }
        const t = setTimeout(() => {
          abortSig.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          clearTimeout(t);
          resolve();
        };
        abortSig.addEventListener('abort', onAbort, { once: true });
      }));

  const checkAbort = async () => {
    if (signal.aborted) throw new AbortScriptSignal();
    opCount++;
    if (opCount > maxLoopOps) {
      throw new Error('Vòng lặp vượt quá giới hạn an toàn (hãy thêm time.sleep trong while True).');
    }
    if (opCount % 32 === 0) {
      await sleepImpl(16, signal);
      if (signal.aborted) throw new AbortScriptSignal();
    }
  };

  async function execStmt(stmt: ParsedStatement): Promise<void> {
    await checkAbort();
    callbacks.onActiveLine?.(stmt.line);
    const sensors = callbacks.getSensors();

    switch (stmt.kind) {
      case 'pass':
        return;
      case 'break':
        throw new LoopBreakSignal();
      case 'continue':
        throw new LoopContinueSignal();
      case 'assign': {
        env[stmt.varName] = evaluateExpr(stmt.expr, env, sensors, stmt.line);
        return;
      }
      case 'call': {
        const evalArgs = stmt.argsExprs.map((a) => evaluateExpr(a, env, sensors, stmt.line));
        switch (stmt.callee) {
          case 'print': {
            const msg = evalArgs.map(formatPyVal).join(' ');
            callbacks.onLog(msg, 'info');
            return;
          }
          case 'robot.forward': {
            const spd = clampNorm(Number(evalArgs[0] ?? 0.6));
            callbacks.setMotors(spd, spd);
            return;
          }
          case 'robot.backward': {
            const spd = clampNorm(Number(evalArgs[0] ?? 0.6));
            callbacks.setMotors(-spd, -spd);
            return;
          }
          case 'robot.left': {
            const spd = clampNorm(Number(evalArgs[0] ?? 0.55));
            callbacks.setMotors(-spd, spd);
            return;
          }
          case 'robot.right': {
            const spd = clampNorm(Number(evalArgs[0] ?? 0.55));
            callbacks.setMotors(spd, -spd);
            return;
          }
          case 'robot.set_motors': {
            const left = clampNorm(Number(evalArgs[0] ?? 0));
            const right = clampNorm(Number(evalArgs[1] ?? 0));
            callbacks.setMotors(left, right);
            return;
          }
          case 'robot.stop': {
            callbacks.stop();
            return;
          }
          case 'robot.set_headlights': {
            const on = evalArgs.length === 0 ? true : isTruthy(evalArgs[0]);
            callbacks.setHeadlights(on);
            return;
          }
          case 'time.sleep':
          case 'sleep': {
            const sec = Math.max(0, Math.min(30, Number(evalArgs[0] ?? 0.5)));
            await sleepImpl(Math.round(sec * 1000), signal);
            if (signal.aborted) throw new AbortScriptSignal();
            return;
          }
          default:
            throw new Error(`Dòng ${stmt.line}: Lệnh '${stmt.callee}(...)' không tồn tại trên JetBot.`);
        }
      }
      case 'for_range': {
        const nums = stmt.argsExprs.map((a) => Math.trunc(Number(evaluateExpr(a, env, sensors, stmt.line))));
        let start = 0;
        let stop = 0;
        let step = 1;
        if (nums.length === 1) {
          stop = nums[0];
        } else if (nums.length === 2) {
          start = nums[0];
          stop = nums[1];
        } else {
          start = nums[0];
          stop = nums[1];
          step = nums[2] || 1;
        }
        for (let v = start; step > 0 ? v < stop : v > stop; v += step) {
          env[stmt.varName] = v;
          try {
            for (const sub of stmt.body) {
              await execStmt(sub);
            }
          } catch (e) {
            if (e instanceof LoopContinueSignal) continue;
            if (e instanceof LoopBreakSignal) break;
            throw e;
          }
        }
        return;
      }
      case 'while': {
        while (!signal.aborted) {
          await checkAbort();
          const latestSensors = callbacks.getSensors();
          const cond = evaluateExpr(stmt.condExpr, env, latestSensors, stmt.line);
          if (!isTruthy(cond)) break;
          try {
            for (const sub of stmt.body) {
              await execStmt(sub);
            }
          } catch (e) {
            if (e instanceof LoopContinueSignal) continue;
            if (e instanceof LoopBreakSignal) break;
            throw e;
          }
        }
        return;
      }
      case 'if': {
        for (const br of stmt.branches) {
          if (br.condExpr === null || isTruthy(evaluateExpr(br.condExpr, env, sensors, br.line))) {
            for (const sub of br.body) {
              await execStmt(sub);
            }
            break;
          }
        }
        return;
      }
    }
  }

  try {
    for (const stmt of ast) {
      await execStmt(stmt);
    }
  } catch (err) {
    if (err instanceof AbortScriptSignal) {
      callbacks.stop();
      return;
    }
    callbacks.stop();
    throw err;
  } finally {
    callbacks.onActiveLine?.(null);
  }
}
