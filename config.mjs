// SPDX-License-Identifier: MIT
// Everything somebody else would change to run their own.
export default {
  ask: 'Would you let AI',                       // the question. Each job fills the blank
  name: 'Would You Let AI ____?',
  line: 'What you can hand to AI, counted out on a table.',
  author: { name: 'James Liu', site: 'https://jamesliuzx.com', linkedin: 'https://www.linkedin.com/in/james-liu-zx/' },
  // Where people find it. GitHub Pages serves the files, and James's own site passes them on (vercel.json in james-portfolio)
  origin: (process.env.SITE_URL || 'https://jamesliuzx.com/would-you-let-ai').replace(/\/+$/, ''),
  zone: 'Asia/Singapore',
  on: true,                                      // false: nothing new goes out, the site stays up
  days: ['Mon', 'Wed', 'Fri'],                   // when a new job goes out. Add 'Tue' and 'Thu' for every weekday
  start: 'sign-off-its-own-work',                // the first post ever. After it, the bank offers the newest story first
  letter: { form: '' },                          // the sign-up address from Kit. Empty: the site offers no form
};
