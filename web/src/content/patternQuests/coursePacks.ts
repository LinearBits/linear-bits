import dataStructures from '@linearbits/course-data-structures/quests';
import algorithms from '@linearbits/course-algorithms/quests';
import design from '@linearbits/course-design/quests';
import { authoredCourseGroup, type AuthoredCourseBank } from '../authoredCourseBank';
import type { PatternQuestDef } from './types';

const banks = [dataStructures, algorithms, design] as AuthoredCourseBank<PatternQuestDef>[];

export const coursePackQuests = (name: string): PatternQuestDef[] =>
  authoredCourseGroup(banks, name);
