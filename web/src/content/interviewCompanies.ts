export interface InterviewCompany {
  id: string;
  name: string;
  shortName: string;
  color: string;
  website: string;
}

export const INTERVIEW_COMPANIES: readonly InterviewCompany[] = [
  {
    id: 'google',
    name: 'Google',
    shortName: 'Google',
    color: '#4285F4',
    website: 'https://google.com',
  },
  {
    id: 'meta',
    name: 'Meta',
    shortName: 'Meta',
    color: '#0866FF',
    website: 'https://meta.com',
  },
  {
    id: 'amazon',
    name: 'Amazon',
    shortName: 'Amazon',
    color: '#D97706',
    website: 'https://amazon.com',
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    shortName: 'Microsoft',
    color: '#0078D4',
    website: 'https://microsoft.com',
  },
  {
    id: 'apple',
    name: 'Apple',
    shortName: 'Apple',
    color: '#64748B',
    website: 'https://apple.com',
  },
  {
    id: 'adobe',
    name: 'Adobe',
    shortName: 'Adobe',
    color: '#EB1000',
    website: 'https://adobe.com',
  },
  {
    id: 'bloomberg',
    name: 'Bloomberg',
    shortName: 'Bloomberg',
    color: '#6366F1',
    website: 'https://bloomberg.com',
  },
  {
    id: 'uber',
    name: 'Uber',
    shortName: 'Uber',
    color: '#475569',
    website: 'https://uber.com',
  },
  {
    id: 'airbnb',
    name: 'Airbnb',
    shortName: 'Airbnb',
    color: '#E54660',
    website: 'https://airbnb.com',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    shortName: 'LinkedIn',
    color: '#0A66C2',
    website: 'https://linkedin.com',
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    shortName: 'Salesforce',
    color: '#0280B9',
    website: 'https://salesforce.com',
  },
  {
    id: 'oracle',
    name: 'Oracle',
    shortName: 'Oracle',
    color: '#C74634',
    website: 'https://oracle.com',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    shortName: 'NVIDIA',
    color: '#5A8A00',
    website: 'https://nvidia.com',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    shortName: 'Netflix',
    color: '#E50914',
    website: 'https://netflix.com',
  },
];

export function getInterviewCompany(id: string): InterviewCompany | undefined {
  const normalized = id.trim().toLowerCase();
  return INTERVIEW_COMPANIES.find(
    (company) => company.id === (normalized === 'facebook' ? 'meta' : normalized),
  );
}
