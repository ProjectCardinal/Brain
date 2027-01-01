'use strict';

const {mock}=require('node:test');

// No admin API or production flag. Only use inside isolated Node test workers.
function withClock(instant) {
  if(!process.env.NODE_TEST_CONTEXT) throw Error('Requires a Node test worker');
  const start=Date.parse(instant);
  if (!Number.isSafeInteger(start) || start<0) throw RangeError('Bad start time');
  mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:start});
  let alive=true;
  return {
    advance(ms) {
      if (!alive || !Number.isSafeInteger(ms) || ms<0 || ms>366*86400000) throw RangeError('Bad test time');
      mock.timers.tick(ms);
      return Date.now();
    },
    midnight() { return this.advance(86400000-Date.now()%86400000); },
    close() { if(alive) mock.timers.reset(); alive=false; }
  };
}
module.exports={withClock};
