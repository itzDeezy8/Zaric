// Runs directly on Ra Cloud PC Node.js Engine
import os from 'os';

const cpus = os.cpus().length;
const freeMb = Math.round(os.freemem() / 1024 / 1024);
console.log('Ra Cloud PC Server Runtime Online');
console.log('Host:', process.platform, process.arch, '| Node:', process.version);
console.log('CPU Cores:', cpus, '| Free RAM:', freeMb, 'MB');
console.log('Generating starter 3D level seed:', Math.floor(100000 + Math.random() * 900000));