/* Bộ chạy test tối giản: test(), các hàm so sánh, và gửi kết quả về tests/run.py. */
'use strict';
const TESTS = [];
const test = (name, fn) => TESTS.push({ name, fn });
class Skip extends Error {}
const skip = msg => { throw new Skip(msg); };
const show = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} — mong đợi ${show(b)}, nhận ${show(a)}`); }
function ok(c, msg = 'điều kiện sai') { if (!c) throw new Error(msg); }
function near(a, b, eps, msg = '') { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg} — mong đợi ≈${b} (±${eps}), nhận ${a}`); }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 5000, msg = 'hết thời gian chờ') {
  const t0 = Date.now();
  for (;;) {
    let v; try { v = await fn(); } catch (e) { v = false; }
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(msg);
    await wait(30);
  }
}

async function runAll() {
  const results = [];
  for (const t of TESTS) {
    const t0 = performance.now();
    try { await t.fn(); results.push({ name: t.name, status: 'pass' }); }
    catch (e) {
      if (e instanceof Skip) results.push({ name: t.name, status: 'skip', msg: e.message });
      else results.push({ name: t.name, status: 'fail', msg: String(e && e.message || e) + (e && e.stack ? '\n' + e.stack.split('\n').slice(1, 4).join('\n') : '') });
    }
    results[results.length - 1].ms = Math.round(performance.now() - t0);
  }
  const out = document.getElementById('out');
  out.textContent = results.map(r => `${r.status.toUpperCase()}  ${r.name}${r.msg ? '\n      ' + r.msg : ''}`).join('\n');
  try { await fetch('/__result', { method: 'POST', body: JSON.stringify({ ua: navigator.userAgent, results }) }); } catch (e) {}
}
