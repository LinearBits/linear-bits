type CourseAnimationVariant = {
  animations: string[];
  default?: string;
  labels?: Record<string, string>;
};

export function courseAnimationVariants(): Record<string, CourseAnimationVariant>;
