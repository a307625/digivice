'use strict';
const assert = require('assert');
const DmgzProfiles = require('../js/devices/dmc-godzilla/profiles.js');
const Steps = require('../js/steps.js');

let pass = 0;
function test(name, fn) {
  fn();
  pass++;
  console.log('PASS:', name);
}

test('dmc-godzilla profiles disable step-sync launch prompt via steps: false', () => {
  for (const variant of ['black', 'classic']) {
    const p = DmgzProfiles.makeProfile(variant);
    assert.strictEqual(p.steps, false, variant + ' profile must set steps: false');
    const show = Steps.shouldShowLaunchPrompt({
      deviceSteps: p.steps !== false,
      inPlay: true,
      hasSavedPromptDate: false,
      today: '2027-01-02'
    });
    assert.strictEqual(show, false, variant + ' must suppress Steps.shouldShowLaunchPrompt');
  }
});

console.log('ALL PASSED (' + pass + ')');
