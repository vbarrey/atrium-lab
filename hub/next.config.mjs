import path from 'node:path'
const doc=[{type:'header',key:'sec-fetch-dest',value:'document'}]
export default { deploymentId:'atrium', turbopack:{root:path.join(import.meta.dirname,'..')}, async rewrites(){ return { beforeFiles:[
 {source:'/pricing',has:doc,destination:'/shell'},{source:'/pricing/:path*',has:doc,destination:'/shell'},
 {source:'/pricing',destination:'http://localhost:3001/pricing'},
 {source:'/pricing/:path*',destination:'http://localhost:3001/pricing/:path*'},
 {source:'/pricing-static/:path*',destination:'http://localhost:3001/pricing-static/:path*'}]}} }
