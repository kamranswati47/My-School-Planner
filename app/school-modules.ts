export type SchoolModule = {
  id: string;
  shortLabel: string;
  label: string;
  description: string;
  status: 'active' | 'planned';
};

export const schoolModules: SchoolModule[] = [
  {
    id: 'lesson-planner',
    shortLabel: 'LP',
    label: 'Lesson Planner',
    description: 'Create, review and save daily lesson plans',
    status: 'active',
  },
  {
    id: 'future-automation-1',
    shortLabel: '+',
    label: 'More school tools',
    description: 'Coming soon',
    status: 'planned',
  },
];
