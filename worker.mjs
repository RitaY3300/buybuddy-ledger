import {handleRates} from './bot-rates.mjs';
export {handleRates};
export default {async fetch(request,env){const url=new URL(request.url);if(url.pathname==='/api/rates')return handleRates(request);if(url.pathname.startsWith('/api/'))return Response.json({error:'查無此功能。'},{status:404});return env.ASSETS.fetch(request);}};
