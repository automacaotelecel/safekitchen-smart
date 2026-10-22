const assert = require('node:assert/strict');
const test = require('node:test');

const { getCommercialPlan, getCommercialPlans, planForAccess } = require('../dist/modules/billing/plans.js');

test('planos comerciais possuem preços e limites válidos', () => {
  const plans = getCommercialPlans();
  assert.equal(plans.length, 2);
  for (const plan of plans) {
    assert.ok(plan.setupAmountCents > 0);
    assert.ok(plan.amountCents > 0);
    assert.ok(plan.maxUsers > 0);
    assert.ok(plan.maxAiAnalysesPerMonth > 0);
  }
  assert.equal(getCommercialPlan('professional').code, 'PRO');
  assert.equal(getCommercialPlan('essential').code, 'START');
  assert.equal(planForAccess('TRIAL').code, 'PRO');

  const start = getCommercialPlan('START');
  const pro = getCommercialPlan('PRO');
  assert.equal(start.name, 'SKS Software');
  assert.equal(pro.name, 'SKS Kit Inicial');
  assert.equal(start.setupAmountCents, 49_700);
  assert.equal(start.amountCents, 29_700);
  assert.equal(pro.setupAmountCents, 99_000);
  assert.equal(pro.amountCents, 29_700);
});
