/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blocksToPythonCode,
  DEFAULT_CODE_BLOCKS,
  parseRobotProgram,
  ROBOT_CODE_PRESETS,
  runRobotProgram,
  RobotLiveSensorSnapshot,
} from './robotCodeRunner';

const makeSensors = (overrides: Partial<RobotLiveSensorSnapshot> = {}): RobotLiveSensorSnapshot => ({
  minFront: 4.5,
  minLeft: 3.2,
  minRight: 2.1,
  lineError: 0.25,
  lineDetected: true,
  posX: 1.5,
  posZ: -2.0,
  headingDeg: 90,
  elevationY: 0.12,
  activeTrackId: 'roundabout',
  ...overrides,
});

test('parseRobotProgram: all built-in presets parse cleanly without syntax errors', () => {
  for (const preset of ROBOT_CODE_PRESETS) {
    const ast = parseRobotProgram(preset.code);
    assert.ok(ast.length > 0, `Preset ${preset.id} should produce AST statements`);
  }
});

test('blocksToPythonCode: generates valid Python code that parses cleanly', () => {
  const py = blocksToPythonCode(DEFAULT_CODE_BLOCKS);
  assert.ok(py.includes('robot.forward(0.65)'));
  assert.ok(py.includes('if lidar.min_front() < 1.40:'));
  const ast = parseRobotProgram(py);
  assert.ok(ast.length >= 5);
});

test('runRobotProgram: executes for-range square maneuver with f-string print logs and motor timings', async () => {
  const motorCalls: Array<[number, number]> = [];
  const logs: string[] = [];
  const sleeps: number[] = [];
  let headlights = false;

  const code = `
from jetbot import Robot
import time
robot = Robot()
robot.set_headlights(True)
for i in range(4):
    print(f"Cạnh {i + 1}")
    robot.forward(0.6)
    time.sleep(1.0)
    robot.right(0.5)
    time.sleep(0.5)
robot.stop()
`;

  const ac = new AbortController();
  await runRobotProgram(
    code,
    {
      setMotors: (l, r) => motorCalls.push([l, r]),
      stop: () => motorCalls.push([0, 0]),
      setHeadlights: (on) => {
        headlights = on;
      },
      getSensors: () => makeSensors(),
      onLog: (msg) => logs.push(msg),
    },
    ac.signal,
    {
      sleepFn: async (ms) => {
        sleeps.push(ms);
      },
    }
  );

  assert.equal(headlights, true);
  assert.deepEqual(logs, ['Cạnh 1', 'Cạnh 2', 'Cạnh 3', 'Cạnh 4']);
  // 4x forward + 4x right + 1x stop = 9 motor commands
  assert.equal(motorCalls.length, 9);
  assert.deepEqual(motorCalls[0], [0.6, 0.6]);
  assert.deepEqual(motorCalls[1], [0.5, -0.5]);
  assert.deepEqual(motorCalls[motorCalls.length - 1], [0, 0]);
  assert.deepEqual(sleeps, [1000, 500, 1000, 500, 1000, 500, 1000, 500]);
});

test('runRobotProgram: evaluates live LiDAR sensors in if/elif/else and arithmetic expressions', async () => {
  const motorCalls: Array<[number, number]> = [];
  const logs: string[] = [];

  const code = `
front = lidar.min_front()
left_d = lidar.min_left()
right_d = lidar.min_right()
if front < 1.2 and left_d > right_d:
    print("Né trái")
    robot.left(0.55)
elif front < 1.2:
    robot.right(0.55)
else:
    robot.forward(0.8)
`;

  const ac = new AbortController();
  await runRobotProgram(
    code,
    {
      setMotors: (l, r) => motorCalls.push([l, r]),
      stop: () => motorCalls.push([0, 0]),
      setHeadlights: () => {},
      getSensors: () => makeSensors({ minFront: 0.9, minLeft: 3.5, minRight: 1.1 }),
      onLog: (m) => logs.push(m),
    },
    ac.signal,
    { sleepFn: async () => {} }
  );

  assert.deepEqual(logs, ['Né trái']);
  assert.deepEqual(motorCalls, [[-0.55, 0.55]]);
});

test('runRobotProgram: aborts while True cleanly when AbortController fires', async () => {
  const ac = new AbortController();
  let ticks = 0;
  let stopped = false;

  const code = `
while True:
    robot.forward(0.5)
    time.sleep(0.05)
`;

  await runRobotProgram(
    code,
    {
      setMotors: () => {
        ticks++;
        if (ticks >= 3) ac.abort();
      },
      stop: () => {
        stopped = true;
      },
      setHeadlights: () => {},
      getSensors: () => makeSensors(),
      onLog: () => {},
    },
    ac.signal,
    { sleepFn: async () => {} }
  );

  assert.equal(ticks, 3);
  assert.equal(stopped, true);
});

test('parseRobotProgram: reports clear Vietnamese syntax errors with line numbers', () => {
  assert.throws(
    () => parseRobotProgram('for i in range(4):\nrobot.forward(0.5)'),
    /Dòng 1/
  );
  assert.throws(
    () => parseRobotProgram('if True:\n    robot.unknown_cmd()'),
    () => true
  );
});
