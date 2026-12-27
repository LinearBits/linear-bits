import { describe, expect, it } from 'vitest';
import { renderTemplate } from '@linearbits/shared/templates';
import { inviteAsTemplate, inviteToKeep, readsWithoutGuest, relinked } from './guestDetails';
import { INVITE_TEMPLATES, INVITE_VARIABLES } from './inviteTemplates';

const PAGE = 'https://learn.example.com/book/token-1';
const SARA = `${PAGE}?name=Sara+Haddad&email=sara%40example.com`;
const sara = { link: SARA, names: ['Sara Haddad', ''], emails: ['sara@example.com'] };

const say = (body: string, guest: string) =>
  renderTemplate(readsWithoutGuest({ subject: '', body }).body, { guest });

describe('readsWithoutGuest', () => {
  it.each([
    ['Hi {{guest}},\n\nPick a time.', 'Hi,\n\nPick a time.', 'Hi Sara,\n\nPick a time.'],
    ['Hello {{guest | first}}, pick a time.', 'Hello, pick a time.', 'Hello Sara, pick a time.'],
    ['Dear {{guest}},', 'Hello,', 'Dear Sara,'],
    ['مرحبا {{guest}}،', 'مرحبا،', 'مرحبا Sara،'],
    ['{{guest}}, pick a time', 'Pick a time', 'Sara, pick a time'],
    ['Pick a time, {{guest}}', 'Pick a time', 'Pick a time, Sara'],
    ['Thank you, {{guest}}!', 'Thank you!', 'Thank you, Sara!'],
    ['Hi {{guest | default: "there"}},', 'Hi there,', 'Hi Sara,'],
  ])('%s', (template, without, withName) => {
    expect(say(template, '')).toBe(without);
    expect(say(template, 'Sara')).toBe(withName);
  });

  it('leaves the blank where the sentence needs the name', () => {
    expect(say('Your call with {{guest}} is next.', '')).toBe('Your call with [[Guest]] is next.');
  });
});

describe('one guest’s details', () => {
  it('moves written wording to the current link and leaves other links alone', () => {
    const body = `Book here: ${SARA}. Read https://learn.example.com/book/token-12 too.`;
    expect(relinked({ subject: '', body }, `${PAGE}?name=Omar`).body).toBe(
      `Book here: ${PAGE}?name=Omar. Read https://learn.example.com/book/token-12 too.`,
    );
  });

  it('turns the link, the name and the email into blanks', () => {
    const { subject, body } = inviteAsTemplate(
      {
        subject: 'For Sara Haddad',
        body: `Hi Sara,\n${SARA}\nI wrote to sara@example.com, Ms Haddad. Saraya is another word.`,
      },
      sara,
    );
    expect(subject).toBe('For {{guest}}');
    expect(body).toBe(
      'Hi {{guest | first}},\n{{link}}\nI wrote to {{guest_email}}, Ms {{guest | last}}. Saraya is another word.',
    );
  });

  it('keeps no guest in the examples a filled-in blank leaves behind', () => {
    const kept = inviteToKeep(
      { subject: '', body: `Hi {{contact}}, {{link}} or ${SARA}` },
      [
        { key: 'contact', label: 'First name', placeholder: 'Sara' },
        { key: 'link', label: 'Booking link', type: 'url', placeholder: SARA },
      ],
      sara,
    );
    expect(kept.payload.body).toBe('Hi {{contact}}, {{link}} or {{link}}');
    expect(kept.variables.map(({ key }) => key)).toEqual(['contact', 'link']);
    expect(JSON.stringify(kept)).not.toMatch(/sara/i);
  });
});

describe('invite messages', () => {
  it('claims no new times the app does not know about', () => {
    const reminder = INVITE_TEMPLATES.find((item) => item.id === 'no-time-picked')!;
    expect(reminder.payload.body).not.toMatch(/new times/);
  });

  it('offers the guest’s email as a blank', () => {
    expect(INVITE_VARIABLES.map((item) => item.key)).toContain('guest_email');
  });
});
