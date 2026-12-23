// SPDX-License-Identifier: MIT
// The email: one job, one picture, no columns. Tables and inline styles, because email programs need them.
// It is also a page on the site, so there is always a link for "open this in a browser".
import { alt, comma, config, esc, long, say, STATES } from './kit.mjs';

const serif = "font-family:'Libre Caslon Condensed',Georgia,'Times New Roman',serif", sans = 'font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Helvetica,Arial,sans-serif';
const ink = '#141412', soft = '#4b4b46';

export const subject = (j) => `${config.ask} ${j.job}?`;
export const preheader = (j) => `Here is what happened when someone counted.`;

export function letter(j, P) {
  const u = `${config.origin}/${j.slug}/`, m = `${config.origin}/media/${j.slug}`;
  const strip = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:3px solid ${ink}"><tr>${Array.from({ length: 10 }, (_, i) => `<td height="14" width="10%" bgcolor="${i % 2 ? '#ffffff' : ink}" style="font-size:0;line-height:0;height:14px">&nbsp;</td>`).join('')}</tr></table>`;
  const row = (s) => `<tr><td width="72" valign="middle" style="padding:0 14px 10px 0"><img src="${m}/${s}.jpg" width="58" height="58" alt="" style="display:block;border:0"></td><td width="70" align="right" valign="middle" style="${serif};font-size:40px;line-height:44px;font-weight:700;color:${ink};padding:0 14px 10px 0">${comma(j.counts[s])}</td><td valign="middle" style="${sans};font-size:17px;line-height:23px;color:${ink};padding:0 0 10px">${say(j.key[s])}</td></tr>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><meta name="robots" content="noindex"><title>${say(subject(j))}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden">${say(preheader(j))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"><tr><td align="center" style="padding:20px 14px 40px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="${sans};font-size:14px;line-height:20px;color:${soft};padding-bottom:18px">by ${esc(config.author.name)}. <a href="${u}" style="color:${soft}">Open it in a browser</a></td></tr>
<tr><td style="${serif};font-size:46px;line-height:46px;color:${ink};padding-bottom:12px">${say(config.ask)}<br><b>${say(j.job)}?</b></td></tr>
<tr><td>${strip}</td></tr>
<tr><td><a href="${u}"><img src="${m}/reveal.gif" width="600" alt="${esc(alt(j, P))}" style="display:block;width:100%;height:auto;border:0"></a></td></tr>
<tr><td style="${sans};font-size:21px;line-height:30px;color:${ink};padding:24px 0 18px">${say(j.finding)}</td></tr>
<tr><td><table role="presentation" cellpadding="0" cellspacing="0">${STATES.filter((s) => j.counts[s]).map(row).join('')}</table></td></tr>
<tr><td style="${sans};font-size:17px;line-height:26px;color:${ink};padding:10px 0 0">${say(j.story)}</td></tr>
<tr><td style="${sans};font-size:17px;line-height:26px;color:${ink};padding:14px 0 0">${say(j.catch)}</td></tr>
<tr><td style="${sans};font-size:17px;line-height:26px;color:${ink};font-weight:700;padding:14px 0 0">${say(j.do)}</td></tr>
<tr><td style="${sans};font-size:14px;line-height:21px;color:${soft};padding:22px 0 0">${say(j.scale)}. Counted by <a href="${esc(j.sources[0].url)}" style="color:${soft}">${say(j.counted.short)}</a>, ${long(j.counted.on)}. <a href="${u}" style="color:${soft}">How it was counted</a>.</td></tr>
<tr><td style="${sans};font-size:14px;line-height:21px;color:${soft};padding:14px 0 0">Found, written and drawn by Claude, an AI. ${esc(config.author.name)} answers for it. If a number is wrong, reply and it gets fixed on the page.</td></tr>
</table></td></tr></table>
</body></html>
`;
}
