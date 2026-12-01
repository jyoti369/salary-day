// Run: node test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src = readFileSync(new URL('./game.html', import.meta.url), 'utf8').match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const G = {}; vm.runInNewContext(src + '\nObject.assign(G,{incomeTax,monthlyTDS,titleFor,mpDays,shareText,inrShort,SALARIES,MP_PER_DAY});', { G, Math, Infinity });
const { incomeTax, monthlyTDS, titleFor, mpDays, shareText, inrShort, SALARIES, MP_PER_DAY } = G;
// tax, hand-computed (new regime, salaried)
assert.equal(incomeTax(1275000), 0);
assert.equal(incomeTax(1300000), 26000);
assert.equal(incomeTax(1800000), 150800);
assert.equal(incomeTax(2400000), Math.round((20000 + 40000 + 60000 + 80000 + 0.25 * 325000) * 1.04)); // 23.25L taxable
let prev = -1; for (let g = 0; g <= 1e8; g += 250000) { const t = incomeTax(g); assert.ok(t >= prev, 'monotonic ' + g); prev = t; }
for (const s of SALARIES) console.log(inrShort(s).padEnd(7), 'TDS/month', String(monthlyTDS(s)).padStart(7), `(${(100 * monthlyTDS(s) / s).toFixed(1)}%)`, '= 1 MP for', mpDays(monthlyTDS(s)), 'days');
assert.equal(monthlyTDS(100000), 0, '12L/yr gross is rebate territory');
assert.equal(monthlyTDS(200000), Math.round(incomeTax(2400000) / 12));
assert.ok(Math.abs(MP_PER_DAY - 124000 * 12 / 365) < 1e-9);
assert.equal(titleFor(0), 'Fully Donated to the Nation'); assert.equal(titleFor(15), 'Middle-Class Survivor'); assert.equal(titleFor(99), 'Are You Even Salaried?');
const t = shareText({ salary: 200000, tds: 24375, kept: 11400, pct: 5.7, top: ['GST', 'School fees'] });
console.log('---\n' + t + '\n---'); assert.ok(t.includes('₹24,375') && t.includes('5.7%'));
assert.ok(shareText({ salary: 60000, tds: 0, kept: 9000, pct: 15, top: ['Toll'] }).includes('rebate'));
console.log('all tests passed');
// custom salaries + new chips
assert.equal(inrShort(1e7), '₹1Cr'); assert.equal(inrShort(1000000), '₹10L'); assert.equal(inrShort(75000), '₹75k');
assert.equal(monthlyTDS(30000), 0); assert.equal(monthlyTDS(106250), 0);   // 12.75L gross - 75k std = 12L, rebate line
assert.ok(monthlyTDS(1e7) > 0 && monthlyTDS(1e7) < 1e7 * 0.4);
console.log('custom salary checks passed');
