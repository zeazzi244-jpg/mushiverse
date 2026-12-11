import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const header='SKU\tParent Identifier\tUnits\tDeveloper Proceeds\tCustomer Price\tCountry Code\tCurrency of Proceeds\tCustomer Currency\tBegin Date\tEnd Date';
function run(rows,...options){
  const folder=mkdtempSync(join(tmpdir(),'mushiverse-report-'));
  const report=join(folder,'sales.tsv');
  try{
    writeFileSync(report,[header,...rows].join('\n'));
    return spawnSync('python3',['scripts/summarize-apple-japan-sales.py',report,'--parent','MUSHIVERSE',...options],{encoding:'utf8'});
  }finally{rmSync(folder,{recursive:true,force:true});}
}
const paid='mushiverse.coins.100\tMUSHIVERSE\t2\t110.2\t160\tJP\tJPY\tJPY\t12/06/2026\t12/06/2026';
const refund='mushiverse.coins.100\tMUSHIVERSE\t-1\t110.2\t-160\tJP\tJPY\tJPY\t12/06/2026\t12/06/2026';

test('Apple report metrics apply refund signs once and exclude other apps and stores',()=>{
  const result=run([paid,refund,paid.replaceAll('MUSHIVERSE','OTHER'),paid.replace('\tJP\t','\tUS\t')]);
  assert.equal(result.status,0,result.stderr);
  const data=JSON.parse(result.stdout);
  assert.deepEqual(data.period,['2026-12-06','2026-12-06']);
  assert.deepEqual(data.packs['mushiverse.coins.100'],{
    paid_units:2, refunded_units:1, customer_amount_net_jpy:'160', developer_proceeds_net_jpy:'110.2'
  });
});

test('report importer rejects mixed periods and does not publish zero for a missing report',()=>{
  assert.notEqual(run([paid,refund.replaceAll('12/06/2026','12/07/2026')]).status,0);
  const result=run([paid.replaceAll('MUSHIVERSE','OTHER')]);
  assert.equal(result.status,0);
  assert.equal(JSON.parse(result.stdout).period,null);
});

test('worldwide reports keep storefront, product and both currencies separate',()=>{
  const us=paid.replace('110.2','0.70').replace('160','0.99').replace('JP\tJPY\tJPY','US\tUSD\tUSD');
  const eur=us.replace('US\tUSD\tUSD','DE\tUSD\tEUR');
  const result=run([paid,refund,us,eur,eur.replace('DE\tUSD','DE\tEUR')],'--worldwide');
  assert.equal(result.status,0,result.stderr);
  const {groups}=JSON.parse(result.stdout);
  assert.equal(groups.length,4);
  assert.equal(groups.find(row=>row.country==='US').customer_amount_net,'1.98');
  assert.equal(groups.find(row=>row.country==='JP').refunded_units,1);
  assert.equal(groups.filter(row=>row.country==='DE').length,2);
});

test('worldwide monitoring distinguishes missing sales data and flags unusual charges', () => {
  const empty = run([], '--worldwide');
  assert.equal(JSON.parse(empty.stdout).has_matching_rows, false);
  const free = paid.replace('110.2', '0').replace('160', '0').replace('JP\tJPY\tJPY', 'SG\tSGD\tSGD');
  const mismatch = paid.replace('JPY\tJPY', 'USD\tUSD');
  const report = run([paid, free, free, mismatch, refund], '--worldwide');
  assert.equal(report.status, 0, report.stderr);
  const data = JSON.parse(report.stdout);
  assert.equal(data.has_matching_rows, true);
  assert.deepEqual(data.alerts.map(a => [a.country, a.reason]), [
    ['JP', 'unexpected_japan_currency'], ['SG', 'zero_customer_price']
  ]);
});

test('worldwide customer and proceeds totals keep different settlement currencies separate', () => {
  const sale = paid.replace('110.2','0.70').replace('160','0.99').replace('JP\tJPY\tJPY','DE\tUSD\tEUR');
  const reversal = sale.replace('\t2\t','\t-1\t').replace('0.99','-0.99');
  const report = run([sale, reversal, sale.replace('DE','FR'), paid], '--worldwide');
  assert.equal(report.status, 0, report.stderr);
  const data = JSON.parse(report.stdout);
  assert.deepEqual(data.customer_net_by_currency, {EUR:'2.97', JPY:'320'});
  assert.deepEqual(data.proceeds_net_by_currency, {USD:'2.10', JPY:'220.4'});
});

test('Apple Analytics preserves separate buyer cohorts and missing values for the same storefront', () => {
  const folder = mkdtempSync(join(tmpdir(), 'analytics-'));
  const report = join(folder, 'buyers.tsv');
  try {
    writeFileSync(report, [
      'Date\tApp Apple Identifier\tContent Apple Identifier\tTerritory\tPaying Users',
      ...['3','2',''].map(count => '2026-12-11\t6826061606\t6837059684\tCA\t' + count),
      '2026-12-11\t1234\t6837059684\tCA\t10'
    ].join('\n'));
    const result = spawnSync('python3', ['scripts/summarize-apple-japan-sales.py',report,'--paying-users'], {encoding:'utf8'});
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout);
    assert.equal(data.counts_are_additive, false);
  assert.deepEqual(data.minimum_paying_users_by_territory, {CA:3});
    assert.deepEqual(data.cohorts.map(row => row.paying_users), [3,2,null]);
    assert.ok(data.cohorts.every(row => row.sku === 'mushiverse.coins.100'));
  } finally {
    rmSync(folder, {recursive:true, force:true});
  }
});

test('country totals span products while preserving customer and settlement currencies', () => {
  const second = paid.replace('coins.100','coins.300').replace('160','320').replace('110.2','220.4');
  const exportResult = run([paid, refund, second], '--worldwide');
  assert.equal(exportResult.status, 0, exportResult.stderr);
  assert.deepEqual(JSON.parse(exportResult.stdout).countries, [{
    country:'JP', paid_units:4, refunded_units:1,
    customer_net_by_currency:{JPY:'800'}, proceeds_net_by_currency:{JPY:'551.0'}
  }]);
});
