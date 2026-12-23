// SPDX-License-Identifier: MIT
// Everything somebody else would change to run their own.
export default {
  ask: 'Would you let AI',                       // the question. Each job fills the blank
  name: 'Would You Let AI ____?',
  line: 'What you can hand to AI, counted out on a table.',
  author: { name: 'James Liu', site: 'https://jamesliuzx.com', linkedin: 'https://www.linkedin.com/in/james-liu-zx/' },
  origin: process.env.SITE_URL || 'https://jamesliuzx.github.io/linkedin-operator-notes',
  zone: 'Asia/Singapore',
  days: ['Mon', 'Wed', 'Fri'],                   // when the press may put a new job on the table
  letter: { form: '' },                          // the sign-up address from Kit. Empty: the site offers no form
};
