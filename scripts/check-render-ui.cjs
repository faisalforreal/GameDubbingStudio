const {_electron}=require('playwright-core'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs')
async function main(){
 const env={...process.env,FOLEY_TEST_HOME:path.resolve('qa/render-ui-'+Date.now())}
 delete env.ELECTRON_RUN_AS_NODE
 const app=await _electron.launch({executablePath:path.resolve('release/win-unpacked/Foley Studio.exe'),args:[],env,timeout:36000})
 const p=await app.firstWindow()
 p.setDefaultTimeout(45000)
 const button=name=>p.getByRole('button',{name,exact:true})
 try{
  await button('Picture').click()
  const save=path.join(env.FOLEY_TEST_HOME,'dubbed.mp4')
  for(const kind of ['Blender','Godot']){
   await button(kind).click()
   const scene=path.resolve('qa/camera/test.'+(kind==='Blender'?'blend':'tscn'))
   await app.evaluate(({dialog,shell},files)=>{
    dialog.showOpenDialog=async()=>({filePaths:[files.scene],canceled:false})
    dialog.showSaveDialog=async()=>({filePath:files.save,canceled:false})
    shell.showItemInFolder=()=>{}
   },{scene,save})
   await button('Choose '+kind+' scene').click()
   await p.getByLabel('Last frame').fill('12')
   await button('Render camera').click()
   await p.locator('.blocking').waitFor({state:'hidden',timeout:90000})
   const error=await p.locator('.toast.error').allTextContents()
   if(error.length)throw Error(error.join(' '))
   await p.getByText('test.'+(kind==='Blender'?'blend':'tscn')+' · 1–12',{exact:true}).waitFor()
   await p.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
   assert.equal(await p.locator('video').evaluate(v=>v.duration),.5)
   await button('Script').click()
   await button('Picture').click()
   assert.equal(await p.getByLabel('Last frame').inputValue(),'12')
   assert.equal(await button('Render camera').isEnabled(),true)
   console.log('PASS packaged camera capture and retained settings',kind)
  }
  await button('Export dubbed MP4').click()
  await p.getByText('Dubbed MP4 saved').waitFor()
  assert(fs.statSync(save).size>1000)
  console.log('PASS packaged dubbed movie export')
 }finally{await app.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
