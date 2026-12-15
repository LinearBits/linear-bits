import { expect, it } from 'vitest';
import { GENERATED_PROBLEM_BRIEFS } from './_generated/problemBriefs';

it('shows deterministic random draws with two worked index examples', () => {
  const cases = GENERATED_PROBLEM_BRIEFS['prep-design-random-pick-index']?.cases;
  expect(cases).toHaveLength(2);
  expect(cases?.[0]?.input).toContain('draws=[0,0,1]');
  expect(cases?.[1]?.input).toContain('draws=[0,1,0]');
  expect(cases?.map((example) => example.output)).toEqual(['index 3', 'index 3']);
});

it('shows the weighted ticket outcomes in both examples', () => {
  const cases = GENERATED_PROBLEM_BRIEFS['prep-design-random-pick-with-weight']?.cases;
  expect(cases).toHaveLength(2);
  expect(cases?.[1]?.input).toContain('tickets=[1,2,3,7,8,10]');
  expect(cases?.map((example) => example.output)).toEqual(['[0, 1]', '[0, 0, 1, 1, 2, 2]']);
});
