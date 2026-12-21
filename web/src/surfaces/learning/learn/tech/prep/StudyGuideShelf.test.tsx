/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TECH_SKILLS } from '@/content/techSkills.data';
import { StudyGuideShelf } from './StudyGuideShelf';
import { guideQuestionIds, topicGuideSummary } from './topicGuides';
import { gradeTopicCard } from './topicReviewCards';

afterEach(cleanup);

const guideNames = () =>
  screen
    .getAllByRole('button', { name: /study guide$/ })
    .map((button) => button.getAttribute('aria-label'));

describe('StudyGuideShelf', () => {
  it('lists a few guides, then every guide on request', () => {
    const onOpen = vi.fn();
    render(<StudyGuideShelf skills={TECH_SKILLS} cards={{}} onOpen={onOpen} />);
    const total = TECH_SKILLS.filter((skill) => topicGuideSummary(skill.id)).length;
    expect(guideNames()).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: `Show all ${total} guides` }));
    expect(guideNames()).toHaveLength(total);
    fireEvent.click(screen.getByRole('button', { name: 'Redis study guide' }));
    expect(onOpen).toHaveBeenCalledWith('redis');
  });

  it('puts a started guide first and shows its progress', () => {
    const [questionId] = guideQuestionIds('kafka');
    const card = gradeTopicCard({ id: questionId!, skillId: 'kafka' }, undefined, 3);
    render(
      <StudyGuideShelf skills={TECH_SKILLS} cards={{ [questionId!]: card }} onOpen={vi.fn()} />,
    );
    expect(guideNames()[0]).toBe('Kafka study guide');
    expect(screen.getByText('1 learning')).toBeTruthy();
  });

  it('is absent when no topic has a guide', () => {
    const { container } = render(<StudyGuideShelf skills={[]} cards={{}} onOpen={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});
