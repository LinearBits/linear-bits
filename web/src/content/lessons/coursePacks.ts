import dataStructures from '@linearbits/course-data-structures/lessons';
import algorithms from '@linearbits/course-algorithms/lessons';
import design from '@linearbits/course-design/lessons';
import { authoredCourseGroup, type AuthoredCourseBank } from '../authoredCourseBank';
import type { LessonDef } from './types';

const banks = [dataStructures, algorithms, design] as AuthoredCourseBank<LessonDef>[];

export const coursePackLessons = (name: string): LessonDef[] => authoredCourseGroup(banks, name);
