from pathlib import Path
import math, wave, struct, random, subprocess, base64, json
from PIL import Image, ImageDraw
root=Path(__file__).resolve().parents[1]/'resources'
def say(name,text,rate):
    payload={'text':text,'out':str(root/(name+'.wav')),'rate':rate}
    subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-File',str(root/'speak.ps1')],input=base64.b64encode(json.dumps(payload).encode())+b'\n',check=True)
say('greeting','Welcome to our very first recording session.',-2)
say('question','Can you hear me clearly?',1)
say('reply','Perfect. Let’s start the show.',-1)
def sample(name,length,fn):
    with wave.open(str(root/(name+'.wav')),'wb') as f:
        f.setparams((1,2,24000,0,'NONE','NONE'))
        f.writeframes(b''.join(struct.pack('<h',int(max(-1,min(1,fn(i/24000)))*32000)) for i in range(int(length*24000))))
def tone(x,t):
    return math.sin(2*math.pi*x*t)
def bell(t):
    return min(1,t*80)*sum(tone(h*440,t)*math.exp(-t*h*1.35)/h for h in (1,2.02,3.13))*.22*min(1,(1.6-t)*12)
def bed(t):
    return min(1,t*2,(12-t)*1.6)*sum(tone(f,t)*(0.5+0.5*math.cos(t*2+f)) for f in [110,164.814,220,261.626,329.63,493.883])*.032
sample('strings',12,bed)
sample('bell',1.6,bell)
im=Image.new('RGBA',(512,512),(0,0,0,0))
d=ImageDraw.Draw(im)
d.rounded_rectangle((8,8,503,503),120,fill='#171920')
for k,h in enumerate([98,218,338,240,134]):
    x=90+k*70
    d.rounded_rectangle((x,256-h//2,x+48,256+h//2),24,fill=['#a996ff','#b19bff','#c5afff','#ae94ff','#9275ed'][k])
im.save(root/'icon.ico',sizes=[(i,i) for i in [16,24,32,48,64,128,256]])
