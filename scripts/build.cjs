const e=require('esbuild')
for(const x of ['main','preload'])e.buildSync({entryPoints:['desktop/'+x+'.ts'],bundle:true,platform:'node',target:'node22',external:['electron'],outfile:'out/'+x+'.cjs'})
