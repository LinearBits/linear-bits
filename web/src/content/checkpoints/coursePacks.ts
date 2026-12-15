import dataStructures from '@linearbits/course-data-structures/checkpoints';
import algorithms from '@linearbits/course-algorithms/checkpoints';
import design from '@linearbits/course-design/checkpoints';
import { authoredCourseGroup, type AuthoredCourseBank } from '../authoredCourseBank';
import type { CheckpointDef } from './types';

const banks = [dataStructures, algorithms, design] as AuthoredCourseBank<CheckpointDef>[];

export const coursePackCheckpoints = (name: string): CheckpointDef[] =>
  authoredCourseGroup(banks, name);
