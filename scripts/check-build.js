'use strict';
const fs=require('node:fs');
const {initAssets,generateImage}=require('../render');
(async()=>{const info=initAssets(['uz','ru','en']);const image=await generateImage('cert1','Oʻktam Gʻaniyev','uz');if(image.length<1000)throw new Error('Image rendering failed');for(const file of ['public/index.html','public/app.js','public/style.css','api/admin.js','api/telegram.js'])if(!fs.existsSync(file))throw new Error('Missing '+file);console.log('Build OK:',info,'; native JPEG:',image.length,'bytes. No account connection.');})().catch(e=>{console.error(e.message);process.exitCode=1;});
