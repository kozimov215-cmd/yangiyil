'use strict';
const {createEndpoints}=require('../serverless-api');
const handlers=createEndpoints();
module.exports=(req,res)=>handlers.admin(req,res);
