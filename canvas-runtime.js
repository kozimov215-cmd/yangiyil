'use strict';
const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas');
const registered=new Set();
function registerFont(file,{family}){const key=file+':'+family;if(registered.has(key))return;if(!GlobalFonts.registerFromPath(file,family))throw new Error('Font could not be loaded: '+family);registered.add(key);}
module.exports={createCanvas,loadImage,registerFont};
