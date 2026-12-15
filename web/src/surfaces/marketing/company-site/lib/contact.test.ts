/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { contactErrors, readContactForm } from './contact';

describe('contactErrors', () => {
  it('names every missing field', () => {
    expect(contactErrors({ name: '', email: '', message: '' })).toEqual({
      name: 'Enter your name.',
      email: 'Enter your email address.',
      message: 'Write a short message.',
    });
  });

  it('flags a malformed address and passes a complete note', () => {
    expect(contactErrors({ name: 'Ada', email: 'ada@nowhere', message: 'Hello' })).toEqual({
      email: 'Enter a valid email address, like ada@example.com.',
    });
    expect(contactErrors({ name: 'Ada', email: 'ada@example.com', message: 'Hello' })).toEqual({});
  });

  // The server refuses these with a 400, so the form says why before sending.
  it('holds a note to the lengths the server accepts', () => {
    const ok = { name: 'Ada', email: 'ada@example.com', message: 'Hello' };
    expect(contactErrors({ ...ok, message: 'Hi' })).toEqual({
      message: 'Write a few more words.',
    });
    expect(contactErrors({ ...ok, message: 'x'.repeat(4000) })).toEqual({});
    // The limit is in UTF-8 bytes: 2,001 Arabic letters are 4,002.
    expect(contactErrors({ ...ok, message: 'ب'.repeat(2001) })).toEqual({
      message: 'Shorten the message: it is too long to send.',
    });
    expect(contactErrors({ ...ok, name: 'A'.repeat(121) })).toEqual({
      name: 'Shorten your name.',
    });
    expect(contactErrors({ ...ok, email: `${'a'.repeat(195)}@ex.com` })).toEqual({
      email: 'Enter a valid email address, like ada@example.com.',
    });
  });
});

describe('readContactForm', () => {
  it('reads and trims the three fields', () => {
    const form = document.createElement('form');
    form.innerHTML =
      '<input name="name" value="  Ada "><input name="email" value="ada@example.com">' +
      '<textarea name="message"> Hello </textarea>';
    expect(readContactForm(form)).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      message: 'Hello',
    });
  });
});
