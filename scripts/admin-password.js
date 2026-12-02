'use strict';
const {hashPassword}=require('../admin-auth');
if(!process.stdin.isTTY){console.error('Bu buyruqni interaktiv terminalda ishga tushiring.');process.exit(1);}
let input='';process.stdout.write('Yangi admin paroli (yozuv yashirin): ');process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding('utf8');
process.stdin.on('data',async chunk=>{for(const c of chunk){if(c==='\u0003'){process.stdin.setRawMode(false);process.exit(1);}if(c==='\r'||c==='\n'){process.stdin.setRawMode(false);process.stdin.pause();if(input.length<12){console.error('\nParol kamida 12 belgi bo‘lsin.');process.exitCode=1;return;}console.log('\nADMIN_PASSWORD_HASH='+await hashPassword(input));input='';return;}if(c==='\u007f'||c==='\b')input=input.slice(0,-1);else if(c>=' '&&input.length<256)input+=c;}});
