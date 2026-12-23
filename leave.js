// 연차 계산 — 근로기준법 제60조 (법률 제21533호, 시행 2026-10-08), 확인일 2026-12-06
// 날짜는 'YYYY-MM-DD' 문자열, 내부는 UTC 기준으로만 계산한다.
var DAY = 86400000;
function d(s) { var p = s.split('-'); return Date.UTC(+p[0], p[1] - 1, +p[2]); }
function iso(t) { return new Date(t).toISOString().slice(0, 10); }
// n개월 뒤 같은 날. 없는 날(31일 등)은 그 달 말일로 맞춘다 (가정)
function addMonths(t, n) {
  var x = new Date(t), y = x.getUTCFullYear(), m = x.getUTCMonth() + n, day = x.getUTCDate();
  var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(day, last));
}
// n년 근속(n>=1)일 때 연차 일수: 15일 + 최초 1년 초과 매 2년 1일, 최대 25일 (제60조 ①④)
function annualDays(n) { return Math.min(25, 15 + Math.floor((n - 1) / 2)); }

function calcLeave(joinStr, baseStr) {
  var join = d(joinStr), base = d(baseStr);
  // 1년 미만 월차: 입사 k개월째 날짜에 1일, 최대 11일 (제60조 ②)
  var monthly = [];
  for (var k = 1; k <= 11; k++) monthly.push({ date: iso(addMonths(join, k)), days: 1 });
  var monthlyEarned = monthly.filter(function (g) { return d(g.date) <= base; }).length;
  var oneYear = addMonths(join, 12); // 1년 근로를 마친 다음 날(366일째) — 대법원 2021다227100

  // 입사일 기준: 입사일 + n년에 발생
  var hire = [];
  for (var n = 1; n <= 30; n++) hire.push({ date: iso(addMonths(join, 12 * n)), years: n, days: annualDays(n) });
  var hireNow = hire.filter(function (g) { return d(g.date) <= base; }).pop() || null;
  var hireNext = hire.filter(function (g) { return d(g.date) > base; })[0];

  // 회계연도(1월 1일 시작) 기준 (가정: 행정해석이 허용하는 관리 방식)
  var jy = new Date(join).getUTCFullYear(), fiscal = [];
  if (iso(join).slice(5) === '01-01') {
    fiscal = hire.map(function (g) { return { date: g.date, days: g.days }; });
  } else {
    var yearLen = (Date.UTC(jy + 1, 0, 1) - Date.UTC(jy, 0, 1)) / DAY;
    var worked = (Date.UTC(jy + 1, 0, 1) - join) / DAY;
    fiscal.push({ date: (jy + 1) + '-01-01', days: Math.round(15 * worked / yearLen * 100) / 100, prorate: true, worked: worked, yearLen: yearLen });
    for (var k2 = 2; k2 <= 30; k2++) fiscal.push({ date: (jy + k2) + '-01-01', days: Math.min(25, 15 + Math.floor((k2 - 2) / 2)) });
  }
  var fiscalNow = fiscal.filter(function (g) { return d(g.date) <= base; }).pop() || null;
  var fiscalNext = fiscal.filter(function (g) { return d(g.date) > base; })[0];

  return {
    serviceDays: Math.floor((base - join) / DAY) + 1,
    monthly: monthly, monthlyEarned: monthlyEarned, firstYearDone: base >= oneYear, oneYear: iso(oneYear),
    hire: hire, hireNow: hireNow, hireNext: hireNext,
    fiscal: fiscal, fiscalNow: fiscalNow, fiscalNext: fiscalNext
  };
}
// 미사용 연차수당 = 일수 × 시급 × 1일 소정근로시간
function leavePay(days, hourly, hours) { return Math.round(days * hourly * (hours || 8)); }

if (typeof module !== 'undefined') module.exports = { calcLeave: calcLeave, annualDays: annualDays, leavePay: leavePay, addMonths: addMonths, d: d, iso: iso };

// 검증: node leave.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert');
  // 제60조 ④: 근속 1·2년 15일, 3년 16일, 5년 17일, 21년 25일, 이후 25일 한도
  [[1, 15], [2, 15], [3, 16], [4, 16], [5, 17], [10, 19], [21, 25], [25, 25]].forEach(function (x) { a.strictEqual(annualDays(x[0]), x[1]); });
  // 1년 미만: 2026-03-01 입사, 12-06 기준 → 4/1~12/1 9일
  var r = calcLeave('2026-03-01', '2026-12-06');
  a.strictEqual(r.monthlyEarned, 9); a.strictEqual(r.hireNow, null); a.strictEqual(r.hireNext.date, '2027-03-01'); a.strictEqual(r.hireNext.days, 15);
  // 2026-01-02 입사: 365일 근무한 2027-01-01엔 15일 없음(11일만), 다음 날 2027-01-02에 15일 (대법원 2021다227100)
  r = calcLeave('2026-01-02', '2027-01-01');
  a.strictEqual(r.monthlyEarned, 11); a.strictEqual(r.hireNow, null); a.strictEqual(r.serviceDays, 365);
  r = calcLeave('2026-01-02', '2027-01-02');
  a.strictEqual(r.hireNow.days, 15); a.ok(r.firstYearDone);
  // 2020-03-01 입사, 2026-12-06 기준 → 2026-03-01에 근속 6년 17일
  r = calcLeave('2020-03-01', '2026-12-06');
  a.strictEqual(r.hireNow.years, 6); a.strictEqual(r.hireNow.days, 17); a.strictEqual(r.hireNext.date, '2027-03-01'); a.strictEqual(r.hireNext.days, 18);
  // 말일 입사: 1/31 → 첫 월차 2/28
  a.strictEqual(calcLeave('2026-01-31', '2026-03-01').monthly[0].date, '2026-02-28');
  // 회계연도: 2025-07-01 입사 → 2026-01-01에 15×184/365=7.56일, 2027·2028 15일, 2029 16일
  r = calcLeave('2025-07-01', '2026-12-06');
  a.strictEqual(r.fiscal[0].days, 7.56); a.strictEqual(r.fiscal[0].worked, 184);
  a.strictEqual(r.fiscalNow.date, '2026-01-01'); a.strictEqual(r.fiscalNext.days, 15);
  a.deepStrictEqual(r.fiscal.slice(1, 4).map(function (g) { return g.days; }), [15, 15, 16]);
  // 1월 1일 입사면 회계연도 = 입사일 기준
  a.strictEqual(calcLeave('2025-01-01', '2026-12-06').fiscalNow.days, 15);
  // 수당: 5일 × 10,700원 × 8시간 = 428,000원 (2027 최저시급)
  a.strictEqual(leavePay(5, 10700), 428000);
  // 본문 '2027년 1월 1일 비례 연차표'·사례·수당표 (plan 99, 2026-12-23)
  [['2026-01-02', 364, 14.96, 11], ['2026-02-01', 334, 13.73, 11], ['2026-03-01', 306, 12.58, 10], ['2026-04-01', 275, 11.3, 9], ['2026-05-01', 245, 10.07, 8], ['2026-06-01', 214, 8.79, 7],
   ['2026-07-01', 184, 7.56, 6], ['2026-08-01', 153, 6.29, 5], ['2026-09-01', 122, 5.01, 4], ['2026-10-01', 92, 3.78, 3], ['2026-11-01', 61, 2.51, 2], ['2026-12-01', 31, 1.27, 1]]
    .forEach(function (x) { var q = calcLeave(x[0], '2027-01-01'); a.deepStrictEqual([q.fiscal[0].worked, q.fiscal[0].days, q.monthlyEarned], [x[1], x[2], x[3]], x[0]); });
  r = calcLeave('2026-04-01', '2027-12-31');
  a.deepStrictEqual([r.monthlyEarned, r.hireNow.date, r.hireNow.days, r.fiscal[0].days, r.fiscalNext.date, r.fiscalNext.days], [11, '2027-04-01', 15, 11.3, '2028-01-01', 15]);
  a.strictEqual(Math.round((11 + 15 - (11 + 11.3)) * 100) / 100, 3.7);
  var hp = 3000000 / 209;
  a.deepStrictEqual([1, 3, 5, 10, 15].map(function (n) { return [leavePay(n, 10700), leavePay(n, hp)]; }),
    [[85600, 114833], [256800, 344498], [428000, 574163], [856000, 1148325], [1284000, 1722488]]);
  var html = require('fs').readFileSync(require('path').join(__dirname, 'index.html'), 'utf8');
  ['14.96일', '13.73일', '12.58일', '11.30일', '10.07일', '8.79일', '7.56일', '6.29일', '5.01일', '3.78일', '2.51일', '1.27일', '22.30일', '3.70일', '14,354원', '114,833', '344,498', '574,163', '1,148,325', '1,722,488', '1,284,000']
    .forEach(function (n) { a.ok(html.indexOf(n) >= 0, '본문 숫자 ' + n); });
  console.log('ok 연차 검증 통과');
}
