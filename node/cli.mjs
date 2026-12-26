#!/usr/bin/env node
// Runs the `redcell` program in place of Node.js, or under it where Node.js is too old for that.
import { spawn } from 'node:child_process';
import { program } from './program.mjs';

let path;
try { path = program(); } catch (error) { console.error(error.message); process.exit(1); }
const args = process.argv.slice(2);
if (process.execve) process.execve(path, ['redcell', ...args], process.env);
const child = spawn(path, args, { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
