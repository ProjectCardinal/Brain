'use strict';

/**
 * Cardinal/intro.js
 * Purely cosmetic boot sequence (your cosmeticWelcome, moved out of index.js). Off by default;
 * enable with CARDINAL_INTRO=true. Nothing here touches game state.
 */

const crypto = require('node:crypto');
// These lines are fictional effects. Keep them out of operational error logs.
const log = (text) => console.log('[Intro] ' + text);

const runAfter = (callback, timeInMs) => setTimeout(callback, timeInMs).unref();
const hex = () => crypto.randomBytes(32).toString('hex');

function playIntro() {
  console.log('WELCOME TO CARDINAL');
  runAfter(() => console.log('Socket: Cardinal Initiate FAIL (1/4)'), 1000);
  runAfter(() => console.log('Socket: Cardinal Initiate FAIL (2/4)'), 2000);
  runAfter(() => console.log('Socket: Cardinal Initiate FAIL (3/4)'), 3000);
  runAfter(() => console.log('Socket: Cardinal Initiate SUCCESS! (4/4)'), 4400);
  runAfter(() => console.log('Socket: Calibrate SIGHT OK'), 4450);
  runAfter(() => console.log('Socket: Calibrate HEARING OK'), 4500);
  runAfter(() => console.log('Socket: Calibrate BRAIN OK'), 4550);
  runAfter(() => console.log('Socket: Calibrate TOUCH OK'), 4600);
  runAfter(() => console.log('Initating Cardinal World Seed'), 4800);
  runAfter(() => {
    for (let i = 0; i < 20; i++) runAfter(() => console.log(hex()), 1000 + i * 100);
  }, 5200);
  runAfter(() => console.log('Sucessfully retrieved World Seed as:', hex()), 8500);
  runAfter(() => console.log('Injecting into Cardinal#' + hex()), 8500);
  runAfter(() => console.log('Sucessfully Injected Into Cardinal! Initate Simple Health Check.'), 8680);
  runAfter(() => log('Hello World'), 8750);
  runAfter(() => log('Checking Velocity Proxy'), 8900);
  runAfter(() => log('Checking Dungeon Proxy'), 9000);
  runAfter(() => log('Checking Main World Proxy'), 9900);
  runAfter(() => {
    for (let i = 0; i < 200; i++) runAfter(() => console.log('GATHER:' + hex()), i * 10);
  }, 10000);
  runAfter(() => {
    for (let i = 0; i < 10; i++) runAfter(() => log('ERROR COULD NOT FIND PLAYER heathcliff', 'error'), 100 + i * 100);
  }, 12000);
  runAfter(() => log('Program: Grant ADMIN to HEATHCLIFF {KILLED}! Pid:0x0382A'), 13500);
  runAfter(() => log('Program: Collect data and send to "api.cardinal.ai/scrape" {KILLED}! Pid:0x9102b'), 13500);
  runAfter(() => log('Clearing Suspicious Programs'), 13500);
  runAfter(() => log('Checking Player Inventories'), 14500);
  runAfter(() => log('Clearing World Generation'), 15500);
  runAfter(() => log('Ensuring Fairness'), 16500);
  runAfter(() => log('Fixxing World Generation'), 17500);
  runAfter(() => log('Booting up Generation Threads'), 18500);
  runAfter(() => log('Booting up Item Threads'), 19500);
  runAfter(() => log('Booting up Skill Threads'), 20500);
  runAfter(() => log('Booting up AI Threads'), 21500);

  const center = Math.max(0, Math.floor((process.stdout.rows || 24) / 2 - 5));
  const bar = '-'.repeat(center);
  runAfter(() => log('Calibrating.'), 25500);
  runAfter(() => {
    for (let i = 0; i < 35; i++) {
      runAfter(() => console.log(`${Math.random().toFixed(2)} | ${Math.random().toFixed(2)} | ${Math.random().toFixed(2)}`), 100 + i * 100);
    }
  }, 26500);
  runAfter(() => log('Calibration done. Start Cardinal.'), 31000);
  runAfter(() => {
    for (let i = 0; i < 40; i++) runAfter(() => console.log(), 100 + i * 100);
  }, 33000);
  runAfter(() => console.log(`${bar}[Cardinal]${bar}`), 38000);
}

module.exports = { playIntro };
