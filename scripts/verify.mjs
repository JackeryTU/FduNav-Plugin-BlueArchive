import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile,mkdtemp,access} from 'node:fs/promises'
import {tmpdir} from 'node:os'
const host=resolve('../FduNav-Desktop')
const require=createRequire(join(host,'package.json'))
const {build}=await import(pathToFileURL(require.resolve('vite')).href)
const temp=await mkdtemp(join(tmpdir(),'fdunav-check-'))
await build({configFile:false,logLevel:'error',build:{ssr:true,outDir:temp,emptyOutDir:false,
    rolldownOptions:{input:{archive:join(host,'src/main/plugin-archive.ts'),manifest:join(host,'src/main/plugin-manifest.ts')},
    output:{entryFileNames:'[name].mjs',chunkFileNames:'[name].mjs'}}}})
const {extractArchive,packageRoot}=await import(pathToFileURL(join(temp,'archive.mjs')).href)
const {parsePluginManifest,pluginEntries}=await import(pathToFileURL(join(temp,'manifest.mjs')).href)
const dest=join(temp,'package')
await extractArchive(resolve('package.zip'),dest)
const root=await packageRoot(dest)
const manifest=parsePluginManifest(JSON.parse(await readFile(join(root,'plugin.json'),'utf8')))
for(const file of pluginEntries(manifest))await access(join(root,file))
console.log(manifest.id,manifest.views)
