"""Generate the original mono sound library. Python 3, standard library only."""
from math import sin, cos, exp, pi, tanh
from random import uniform as rnd, seed
from pathlib import Path
import wave, array
seed(2233)
rate = 22050
root = Path(__file__).resolve().parent.parent / 'public/audio'
root.mkdir(parents=True,exist_ok=True)

def render(name, length, source):
    pcm = array.array("h")
    for i in range(int(length*rate)):
        t = i/rate
        fade = min(1,t*160,(length-t)*90)
        pcm.append(int(30000*fade*tanh(source(t))))
    with wave.open(str(root/(name+'.wav')), 'wb') as f:
        f.setparams((1,2,rate,0,'NONE','NONE'))
        f.writeframes(pcm.tobytes())

def noise(cutoff):
    state = 0
    def value():
        nonlocal state
        state+=cutoff*(rnd(-1,1)-state)
        return state
    return value

def grains(name,duration,count,pitch,squeak):
    crush=noise(.14)
    seq=[(rnd(.001,duration*.64)**1.16,rnd(.001,.014),rnd(.2,1)) for i in range(count)]
    freq=0
    def tick(t):
        nonlocal freq
        k=t/duration
        freq+=2*pi*(pitch*(.63+1.2*k)+rnd(-46,46))/rate
        env=(1-k)**2*(.5+.5*sin(k*10.)**2)
        v=sum((1-abs(t-start)/width)**2*level for start,width,level in seq if abs(t-start)<width)
        body=crush()*1.74 + .36*sin(590*t-364*t*t)*exp(-21*t)
        return env*(body+(rnd(-1,1)*v*.53+squeak*sin(freq))*(.7+sin(t*51)*.32))
    render(name,duration,tick)

for i in range(3):
    grains('snow'+str(i),.44,92,646+i*71,.16)
    grains('packed'+str(i),.31,64,492+i*55,.09)
    grains('wet'+str(i),.27,26,256,.0)
grains('clump',.71,143,228,.053)
render('drip',.28,lambda t: .6*exp(-31*t)*sin(t*2*pi*(830+4920*t))+.12*sin(t*7512)*exp(-51*t))
n=noise(.22)
render('bark',.82,lambda t: sum((n()*.62+.5*sin(2*pi*t*(472-410*(t-x)))+.19*sin(2*pi*t*(932-630*(t-x))))*exp(-((t-x)*19)**2) for x in [.17,.46]))
# Low-passed speech-like formants with irregular pauses, barely audible through walls.
for idx in range(2):
    syllables=[]
    start=0
    while start<5:
        length=rnd(.085,.24)
        syllables.append((start,length,rnd(104,160)+idx*62,rnd(320,720),rnd(850,1630)))
        start+=length+rnd(.005,.095)+(rnd(.37,.7) if rnd(0,1)<.18 else 0)
    def voices(t):
        for x,l,f,m,h in syllables:
            if x<t<x+l:
                k=(t-x)/l
                a=2*pi*(t-x)*f*(1.06-k*.04)
                return sin(k*pi)*(.16*sin(a)+.11*sin(2*a)+.20*sin(round(m/f)*a)+.16*sin(round(h/f)*a)+rnd(-.028,.028))
        return 0
    render('room'+str(idx),5.2,voices)
for name,length,cutoff in [('wind',9,.029),('twigs',5,.65),('traffic',7,.07),('heater',4,.016),('idle',4,.058)]:
    a=noise(cutoff)
    b=noise(cutoff*.27)
    def tick(t):
        phase=t*2*pi/length
        n=a()-.36*b()
        if name=='twigs': return n*(.05+.37*sin(3*phase)**10)*(.75+.23*sin(103*phase))
        if name=='traffic': return n*(.45+2.7*sin(phase*.5)**6)
        if name=='heater': return n*1.31+.17*sin(2*pi*60*t)+.04*sin(2*pi*120*t)
        if name=='idle':
            motor=2*pi*31*t+.12*sin(phase*3)
            return n*.55+(.14*sin(motor*2)+.12*sin(motor*3)+.07*sin(motor*4)+.028*sin(motor*8))*(1+.26*sin(motor))
        return n*(1.42+.43*sin(phase*2)+.31*sin(phase*3))+.017*sin(2*pi*173*t+sin(phase*2)*18)
    render(name,length,tick)
