import { describe, expect, it } from 'vitest';
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import {
  certificationTier,
  indexCertificationCredentials,
  normalizeCatalog,
} from './certificationCatalog';

describe('normalizeCatalog', () => {
  it('accepts a well-formed server catalog', () => {
    const normalized = normalizeCatalog({
      version: '2026.08',
      certifications: [
        {
          id: 'dsa-foundations',
          title: 'DSA Foundations',
          description: 'Core track',
          version: '2026.08',
          requirements: [
            { kind: 'problems_solved', count: 25 },
            { kind: 'courses_completed', count: 1 },
          ],
        },
      ],
    });
    expect(normalized).toHaveLength(1);
    expect(normalized?.[0]?.id).toBe('dsa-foundations');
    expect(normalized?.[0]?.requirements).toHaveLength(2);
  });

  it('rejects unknown requirement kinds', () => {
    expect(
      normalizeCatalog({
        version: '2026.08',
        certifications: [
          {
            id: 'x',
            title: 'X',
            description: 'X certification',
            version: '2026.08',
            requirements: [{ kind: 'not_a_kind' as 'problems_solved', count: 1 }],
          },
        ],
      }),
    ).toBeNull();
  });

  it('rejects empty or incomplete catalogs', () => {
    expect(normalizeCatalog({ version: '2026.08', certifications: [] })).toBeNull();
    expect(
      normalizeCatalog({
        version: '2026.08',
        certifications: [
          { id: '', title: 'X', description: '', version: '2026.08', requirements: [] },
        ],
      }),
    ).toBeNull();
  });
});

describe('indexCertificationCredentials', () => {
  const base = {
    id: 'c1',
    profileId: 'p1',
    contentVersion: '2026.08',
    publicSlug: 'slug-1',
    verifyPath: '/verify/slug-1',
    signingKeyId: 'k1',
    issuedAt: '2026-01-01T00:00:00Z',
  } satisfies Partial<Credential>;

  it('indexes issued certification credentials by subject id', () => {
    const credentials: Credential[] = [
      {
        ...base,
        id: 'c1',
        subjectKind: 'certification',
        subjectId: 'dsa-foundations',
        status: 'issued',
        publicSlug: 'foundations-slug',
        verifyPath: '/verify/foundations-slug',
      },
      {
        ...base,
        id: 'c2',
        subjectKind: 'problem',
        subjectId: 'two-sum',
        status: 'issued',
        publicSlug: 'problem-slug',
        verifyPath: '/verify/problem-slug',
      },
      {
        ...base,
        id: 'c3',
        subjectKind: 'certification',
        subjectId: 'dsa-practitioner',
        status: 'revoked',
        publicSlug: 'revoked-slug',
        verifyPath: '/verify/revoked-slug',
      },
    ];
    const indexed = indexCertificationCredentials(credentials);
    expect(Object.keys(indexed)).toEqual(['dsa-foundations']);
    expect(indexed['dsa-foundations']?.publicSlug).toBe('foundations-slug');
  });

  it('keeps the latest credential when a newer rules version was claimed', () => {
    const credential = (id: string, contentVersion: string, issuedAt: string): Credential => ({
      ...base,
      id,
      contentVersion,
      issuedAt,
      subjectKind: 'certification',
      subjectId: 'dsa-foundations',
      status: 'issued',
      publicSlug: `slug-${id}`,
      verifyPath: `/verify/slug-${id}`,
    });
    // The server lists newest first.
    const indexed = indexCertificationCredentials([
      credential('new', '2026.10', '2026-10-01T00:00:00Z'),
      credential('old', '2026.08', '2026-08-01T00:00:00Z'),
    ]);
    expect(indexed['dsa-foundations']?.publicSlug).toBe('slug-new');
    expect(indexed['dsa-foundations']?.contentVersion).toBe('2026.10');
    const undated = indexCertificationCredentials([
      credential('new', '2026.10', '2026-10-01T00:00:00Z'),
      credential('bad', '2026.09', 'not a date'),
    ]);
    expect(undated['dsa-foundations']?.publicSlug).toBe('slug-new');
  });
});

describe('certificationTier', () => {
  it('maps known DSA ladder ids', () => {
    expect(certificationTier('dsa-foundations')).toBe('foundations');
    expect(certificationTier('dsa-practitioner')).toBe('practitioner');
    expect(certificationTier('dsa-master')).toBe('master');
    expect(certificationTier('other')).toBe('default');
  });
});
