'use strict';
const {createEndpoints}=require('../serverless-api');
const handlers=createEndpoints();
module.exports=(req,res)=>handlers.telegram(req,res);
