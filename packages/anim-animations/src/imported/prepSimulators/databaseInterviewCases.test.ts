import { expect, it } from 'vitest';
import { PREP_DATA } from '../prepManifest';
import { PROBLEM_PORTS } from '../languagePorts';
import { DATABASE_INTERVIEW_CONFIGS } from './databaseInterviewCases';
import {
  makeDatabaseInterviewSimulator,
  solveDatabaseInterviewProblem,
} from './databaseInterviewSimulator';

const normalized = (rows: readonly Record<string, unknown>[]) =>
  rows.map((row) => JSON.stringify(row, Object.keys(row).sort())).sort();

it('publishes ten complete database practice problems with verified examples', () => {
  const configs = Object.values(DATABASE_INTERVIEW_CONFIGS);
  expect(configs).toHaveLength(10);
  for (const config of configs) {
    const problem = PREP_DATA.find((entry) => entry.id === config.id);
    expect(problem?.topic, config.id).toBe('database');
    expect(problem?.sql, config.id).toContain('SELECT');
    expect(problem?.code, config.id).toContain('func ');
    expect(PROBLEM_PORTS[config.id]?.python, config.id).toBeTruthy();
    expect(PROBLEM_PORTS[config.id]?.java, config.id).toBeTruthy();
    expect(config.quiz).toHaveLength(3);
    for (const question of config.quiz) {
      expect(
        question.choices.filter((choice) => choice.correct),
        `${config.id} ${question.id}`,
      ).toHaveLength(1);
    }
    const simulator = makeDatabaseInterviewSimulator(config);
    expect(simulator.runnerCases).toHaveLength(config.cases.length);
    for (const sample of config.cases) {
      const result = solveDatabaseInterviewProblem(config.id, sample.value);
      expect(normalized(result), `${config.id} ${sample.id}`).toEqual(normalized(sample.expected));
      const frames = simulator.record(sample.value);
      expect(frames).toHaveLength(4);
      expect(JSON.parse(simulator.verdict!(frames).label)).toEqual(result);
    }
  }
});

it('terminates cleanly without hanging when reporting-hierarchy-depth receives cyclic managerId rows', () => {
  const rows = solveDatabaseInterviewProblem('prep-database-reporting-hierarchy-depth', {
    employees: [
      { id: 1, name: 'CEO', managerId: 0 },
      { id: 2, name: 'VP', managerId: 1 },
      { id: 3, name: 'Lead', managerId: 2 },
      { id: 2, name: 'CycleBack', managerId: 3 },
    ],
  });
  expect(rows).toEqual([
    { Employee: 'CEO', Depth: 0 },
    { Employee: 'VP', Depth: 1 },
    { Employee: 'Lead', Depth: 2 },
  ]);
});
